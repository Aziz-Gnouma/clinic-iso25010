import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { Actor } from '../../../application/shared/actor';
import { Role } from '../../../domain/shared/role';
import { CatalogService } from '../../../infrastructure/admin/catalog.service';
import { CurrentActor, Roles } from '../shared/auth';

const toBool = ({ value }: { value: unknown }) => value === true || value === 'true';

export class MedicationDto {
  @ApiProperty({ example: 'Paracetamol' }) @IsString() @Length(1, 120) name!: string;
  @ApiProperty({ example: 'Tablet' }) @IsString() @Length(1, 60) form!: string;
  @ApiProperty({ example: '500 mg' }) @IsString() @Length(1, 60) strength!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateMedicationDto extends PartialType(MedicationDto) {}

export class SpecialtyDto {
  @ApiProperty({ example: 'Cardiology' }) @IsString() @Length(2, 80) name!: string;
}

export class UpdateDoctorDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 40) licenseNumber?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  specialtyIds?: string[];
}

export class CatalogQuery {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() specialtyId?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() includeInactive?: boolean;
}

@ApiTags('catalog')
@ApiBearerAuth()
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('doctors')
  doctors(@Query() query: CatalogQuery) {
    return this.catalog.listDoctors(query);
  }

  @Patch('doctors/:id')
  @Roles(Role.ADMIN)
  updateDoctor(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDoctorDto) {
    return this.catalog.updateDoctor(id, dto);
  }

  @Get('specialties')
  specialties() {
    return this.catalog.listSpecialties();
  }

  @Post('specialties')
  @Roles(Role.ADMIN)
  createSpecialty(@Body() dto: SpecialtyDto) {
    return this.catalog.createSpecialty(dto.name);
  }

  @Get('medications')
  @Roles(Role.ADMIN, Role.DOCTOR, Role.RECEPTIONIST)
  medications(@Query() query: CatalogQuery) {
    return this.catalog.listMedications(query);
  }

  @Get('medications/:id')
  @Roles(Role.ADMIN, Role.DOCTOR, Role.RECEPTIONIST)
  medication(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.getMedication(id);
  }

  @Post('medications')
  @Roles(Role.ADMIN)
  createMedication(@CurrentActor() actor: Actor, @Body() dto: MedicationDto) {
    return this.catalog.createMedication(actor, dto);
  }

  @Patch('medications/:id')
  @Roles(Role.ADMIN)
  updateMedication(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMedicationDto) {
    return this.catalog.updateMedication(actor, id, dto);
  }

  @Delete('medications/:id')
  @Roles(Role.ADMIN)
  @HttpCode(204)
  async removeMedication(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    await this.catalog.removeMedication(actor, id);
  }
}
