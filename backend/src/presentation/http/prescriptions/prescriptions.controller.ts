import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { AddPrescriptionItemUseCase } from '../../../application/prescriptions/add-prescription-item.use-case';
import { ChangePrescriptionStatusUseCase } from '../../../application/prescriptions/change-prescription-status.use-case';
import { DraftPrescriptionUseCase } from '../../../application/prescriptions/draft-prescription.use-case';
import { RemovePrescriptionItemUseCase } from '../../../application/prescriptions/remove-prescription-item.use-case';
import { SignPrescriptionUseCase } from '../../../application/prescriptions/sign-prescription.use-case';
import { ForbiddenError, NotFoundError } from '../../../application/shared/application-error';
import { Actor } from '../../../application/shared/actor';
import { PrescriptionStatus } from '../../../domain/prescription/prescription';
import { Role } from '../../../domain/shared/role';
import { PrescriptionFilters, PrescriptionQueries } from '../../../infrastructure/queries/prescription.queries';
import { CurrentActor } from '../shared/auth';
import { PaginationQuery, toPageRequest } from '../shared/dto';

export class DraftDto {
  @ApiProperty() @IsUUID() appointmentId!: string;
}

export class ItemDto {
  @ApiProperty() @IsUUID() medicationId!: string;
  @ApiProperty({ example: '1 tablet 3 times a day' }) @IsString() @Length(1, 200) dosage!: string;
  @ApiProperty({ example: 2 }) @Type(() => Number) @IsInt() @Min(1) @Max(100) quantity!: number;
  @ApiProperty({ example: 7 }) @Type(() => Number) @IsInt() @Min(1) @Max(365) durationDays!: number;
}

export class ListPrescriptionsQuery extends PaginationQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() patientId?: string;
  @ApiPropertyOptional({ enum: PrescriptionStatus }) @IsOptional() @IsEnum(PrescriptionStatus) status?: PrescriptionStatus;
}

const PATIENT_VISIBLE = [PrescriptionStatus.SIGNED, PrescriptionStatus.DISPENSED];

function scopeFilters(actor: Actor, query: ListPrescriptionsQuery): PrescriptionFilters {
  if (actor.role === Role.PATIENT) return { patientId: actor.patientId ?? 'none', statusIn: PATIENT_VISIBLE };
  if (actor.role === Role.DOCTOR) return { ...query, doctorId: actor.doctorId ?? 'none' };
  return { patientId: query.patientId, status: query.status };
}

@ApiTags('prescriptions')
@ApiBearerAuth()
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(
    private readonly draft: DraftPrescriptionUseCase,
    private readonly addItem: AddPrescriptionItemUseCase,
    private readonly removeItem: RemovePrescriptionItemUseCase,
    private readonly sign: SignPrescriptionUseCase,
    private readonly changeStatus: ChangePrescriptionStatusUseCase,
    private readonly queries: PrescriptionQueries,
  ) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: ListPrescriptionsQuery) {
    return this.queries.list(scopeFilters(actor, query), toPageRequest(query));
  }

  @Get(':id')
  async findOne(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    const rx = await this.queries.findById(id);
    if (!rx) throw new NotFoundError('Prescription', id);
    const patientDenied =
      actor.role === Role.PATIENT && (rx.patientId !== actor.patientId || !PATIENT_VISIBLE.includes(rx.status as PrescriptionStatus));
    const doctorDenied = actor.role === Role.DOCTOR && rx.doctorId !== actor.doctorId;
    if (patientDenied || doctorDenied) throw new ForbiddenError();
    return rx;
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body() dto: DraftDto) {
    return this.draft.execute(actor, dto);
  }

  @Post(':id/items')
  add(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ItemDto) {
    return this.addItem.execute(actor, { prescriptionId: id, item: { ...dto } });
  }

  @Delete(':id/items/:medicationId')
  remove(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('medicationId', ParseUUIDPipe) medicationId: string,
  ) {
    return this.removeItem.execute(actor, { prescriptionId: id, medicationId });
  }

  @Post(':id/sign')
  signPrescription(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.sign.execute(actor, { prescriptionId: id });
  }

  @Post(':id/dispense')
  dispense(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.changeStatus.execute(actor, { prescriptionId: id, action: 'dispense' });
  }

  @Post(':id/cancel')
  cancel(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.changeStatus.execute(actor, { prescriptionId: id, action: 'cancel' });
  }
}
