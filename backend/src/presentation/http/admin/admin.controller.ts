import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { Actor } from '../../../application/shared/actor';
import { Role } from '../../../domain/shared/role';
import { UserAdminService } from '../../../infrastructure/admin/user-admin.service';
import { AuditQueries } from '../../../infrastructure/queries/audit.queries';
import { DashboardQueries } from '../../../infrastructure/queries/dashboard.queries';
import { CurrentActor, Roles } from '../shared/auth';
import { DateRangeQuery, PaginationQuery, toPageRequest } from '../shared/dto';

/** SEC-04 password policy: 10+ chars with upper, lower, digit and symbol. */
export const PASSWORD_POLICY = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/;

export class CreateUserDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty() @IsString() @Length(2, 120) fullName!: string;

  @ApiProperty({ description: '10+ chars, upper, lower, digit and symbol' })
  @Matches(PASSWORD_POLICY, { message: 'Password must be 10+ characters with upper, lower, digit and symbol' })
  password!: string;

  @ApiProperty({ enum: Role }) @IsEnum(Role) role!: Role;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 40) licenseNumber?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  specialtyIds?: string[];

  @ApiPropertyOptional() @IsOptional() @IsUUID() patientId?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 120) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() unlock?: boolean;
}

export class UsersQuery extends PaginationQuery {
  @ApiPropertyOptional({ enum: Role }) @IsOptional() @IsEnum(Role) role?: Role;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
}

export class AuditQuery extends DateRangeQuery {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) action?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() actorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) entityType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) entityId?: string;
}

export class DashboardQuery extends DateRangeQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() doctorId?: string;
}

const DAY_MS = 86_400_000;

@ApiTags('admin')
@ApiBearerAuth()
@Controller()
export class AdminController {
  constructor(
    private readonly users: UserAdminService,
    private readonly audit: AuditQueries,
    private readonly dashboard: DashboardQueries,
  ) {}

  @Get('users')
  @Roles(Role.ADMIN)
  listUsers(@Query() query: UsersQuery) {
    return this.users.list({ role: query.role, q: query.q }, toPageRequest(query));
  }

  @Post('users')
  @Roles(Role.ADMIN)
  createUser(@CurrentActor() actor: Actor, @Body() dto: CreateUserDto) {
    return this.users.create(actor, dto);
  }

  @Patch('users/:id')
  @Roles(Role.ADMIN)
  updateUser(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto) {
    return this.users.update(actor, id, dto);
  }

  @Get('audit-logs')
  @Roles(Role.ADMIN)
  auditLogs(@Query() query: AuditQuery) {
    return this.audit.list(query, toPageRequest(query));
  }

  /** Aggregated KPIs. Defaults to the last 30 days; doctors only see their own figures. */
  @Get('dashboard')
  @Roles(Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR)
  summary(@CurrentActor() actor: Actor, @Query() query: DashboardQuery) {
    const to = query.to ?? new Date(Date.now() + DAY_MS);
    const from = query.from ?? new Date(to.getTime() - 31 * DAY_MS);
    const doctorId = actor.role === Role.DOCTOR ? (actor.doctorId ?? undefined) : query.doctorId;
    return this.dashboard.summary({ from, to, doctorId });
  }
}
