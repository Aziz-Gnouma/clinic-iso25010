import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { RegisterPatientUseCase } from '../../../application/patients/register-patient.use-case';
import { UpdatePatientContactUseCase } from '../../../application/patients/update-patient-contact.use-case';
import { GetMedicalRecordUseCase } from '../../../application/records/get-medical-record.use-case';
import { ForbiddenError, NotFoundError } from '../../../application/shared/application-error';
import { Actor, assertPatientOwnership } from '../../../application/shared/actor';
import { Role } from '../../../domain/shared/role';
import { CatalogService } from '../../../infrastructure/admin/catalog.service';
import { PatientQueries } from '../../../infrastructure/queries/patient.queries';
import { CurrentActor, Roles } from '../shared/auth';
import { PaginationQuery, toPageRequest } from '../shared/dto';

export class CreatePatientDto {
  @ApiProperty({ example: '12345678', description: 'Tunisian CIN, 8 digits' })
  @Matches(/^\d{8}$/)
  nationalId!: string;

  @ApiProperty() @IsString() @Length(1, 100) firstName!: string;
  @ApiProperty() @IsString() @Length(1, 100) lastName!: string;
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ example: '+21622333444' }) @IsString() @Length(8, 20) phone!: string;

  @ApiProperty({ type: String, format: 'date', example: '1990-05-12' })
  @Type(() => Date)
  @IsDate()
  birthDate!: Date;
}

export class UpdateContactDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty() @IsString() @Length(8, 20) phone!: string;
}

export class SearchPatientsQuery extends PaginationQuery {
  @ApiPropertyOptional({ description: 'Name, email or national ID fragment' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

const STAFF = [Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR];

@ApiTags('patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(
    private readonly register: RegisterPatientUseCase,
    private readonly updateContact: UpdatePatientContactUseCase,
    private readonly medicalRecord: GetMedicalRecordUseCase,
    private readonly queries: PatientQueries,
    private readonly catalog: CatalogService,
  ) {}

  @Get()
  @Roles(...STAFF)
  search(@Query() query: SearchPatientsQuery) {
    return this.queries.search(query.q, toPageRequest(query));
  }

  @Get(':id')
  async findOne(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    if (actor.role === Role.PATIENT) assertPatientOwnership(actor, id);
    const patient = await this.queries.findById(id);
    if (!patient) throw new NotFoundError('Patient', id);
    return patient;
  }

  @Post()
  @Roles(Role.ADMIN, Role.RECEPTIONIST)
  async create(@CurrentActor() actor: Actor, @Body() dto: CreatePatientDto) {
    const patient = await this.register.execute(actor, dto);
    return this.queries.findById(patient.id);
  }

  @Patch(':id/contact')
  @HttpCode(204)
  async patchContact(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContactDto) {
    await this.updateContact.execute(actor, { patientId: id, ...dto });
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(204)
  remove(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.removePatient(actor, id);
  }

  @Get(':id/medical-record')
  @Roles(Role.DOCTOR, Role.PATIENT)
  record(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    if (actor.role === Role.PATIENT && actor.patientId !== id) throw new ForbiddenError();
    return this.medicalRecord.execute(actor, id);
  }
}
