import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { LoginUseCase } from '../../../application/auth/login.use-case';
import { Actor } from '../../../application/shared/actor';
import { CurrentActor, Public } from '../shared/auth';
import { LoginRateLimitGuard } from '../shared/login-rate-limit.guard';

export class LoginDto {
  @ApiProperty({ example: 'admin@mediclinic.tn' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'Admin#2026!' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly login: LoginUseCase) {}

  @Public()
  @UseGuards(LoginRateLimitGuard)
  @Post('login')
  @HttpCode(200)
  signIn(@Body() dto: LoginDto) {
    return this.login.execute(dto);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentActor() actor: Actor) {
    return actor;
  }
}
