import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { AddConsultationNoteUseCase } from '../../../application/appointments/add-consultation-note.use-case';
import {
  AdvanceAppointmentUseCase,
  AppointmentAction,
  APPOINTMENT_ACTIONS,
} from '../../../application/appointments/advance-appointment.use-case';
import { BookAppointmentUseCase } from '../../../application/appointments/book-appointment.use-case';
import { CancelAppointmentUseCase } from '../../../application/appointments/cancel-appointment.use-case';
import { ForbiddenError, NotFoundError } from '../../../application/shared/application-error';
import { Actor } from '../../../application/shared/actor';
import { AppointmentStatus } from '../../../domain/scheduling/appointment';
import { Role } from '../../../domain/shared/role';
import { AppointmentFilters, AppointmentQueries } from '../../../infrastructure/queries/appointment.queries';
import { CurrentActor } from '../shared/auth';
import { DateRangeQuery, toPageRequest } from '../shared/dto';

export class BookAppointmentDto {
  @ApiProperty() @IsUUID() patientId!: string;
  @ApiProperty() @IsUUID() doctorId!: string;

  @ApiProperty({ type: String, format: 'date-time', example: '2026-11-16T09:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  start!: Date;

  @ApiProperty({ example: 30, enum: [15, 30, 45, 60] }) @Type(() => Number) @IsInt() durationMinutes!: number;
  @ApiProperty({ example: 'Persistent cough' }) @IsString() @Length(1, 500) reason!: string;
}

export class AppointmentActionDto {
  @ApiProperty({ enum: Object.keys(APPOINTMENT_ACTIONS) })
  @IsIn(Object.keys(APPOINTMENT_ACTIONS))
  action!: AppointmentAction;
}

export class CancelDto {
  @ApiProperty() @IsString() @Length(1, 500) reason!: string;
}

export class NoteDto {
  @ApiProperty() @IsString() @Length(1, 5000) content!: string;
}

export class ListAppointmentsQuery extends DateRangeQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() doctorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() patientId?: string;
  @ApiPropertyOptional({ enum: AppointmentStatus }) @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
}

/** Patients only see their own appointments, doctors only their own agenda. */
function scopeFilters(actor: Actor, query: ListAppointmentsQuery): AppointmentFilters {
  const filters: AppointmentFilters = { ...query };
  if (actor.role === Role.PATIENT) filters.patientId = actor.patientId ?? 'none';
  if (actor.role === Role.DOCTOR) filters.doctorId = actor.doctorId ?? 'none';
  return filters;
}

@ApiTags('appointments')
@ApiBearerAuth()
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly book: BookAppointmentUseCase,
    private readonly advance: AdvanceAppointmentUseCase,
    private readonly cancelUseCase: CancelAppointmentUseCase,
    private readonly addNote: AddConsultationNoteUseCase,
    private readonly queries: AppointmentQueries,
  ) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: ListAppointmentsQuery) {
    return this.queries.list(scopeFilters(actor, query), toPageRequest(query));
  }

  @Get(':id')
  async findOne(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    const appointment = await this.queries.findById(id);
    if (!appointment) throw new NotFoundError('Appointment', id);
    const ownsAsPatient = actor.role !== Role.PATIENT || appointment.patientId === actor.patientId;
    const ownsAsDoctor = actor.role !== Role.DOCTOR || appointment.doctorId === actor.doctorId;
    if (!ownsAsPatient || !ownsAsDoctor) throw new ForbiddenError();
    return appointment;
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body() dto: BookAppointmentDto) {
    return this.book.execute(actor, dto);
  }

  @Post(':id/actions')
  act(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AppointmentActionDto) {
    return this.advance.execute(actor, { appointmentId: id, action: dto.action });
  }

  @Post(':id/cancel')
  cancel(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDto) {
    return this.cancelUseCase.execute(actor, { appointmentId: id, reason: dto.reason });
  }

  @Post(':id/notes')
  note(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto) {
    return this.addNote.execute(actor, { appointmentId: id, content: dto.content });
  }
}
