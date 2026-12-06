import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { IsEnum, IsString } from "class-validator";
import { BankAuthGuard, type BankAuthRequest } from "../../auth/bank-auth.guard";
import { BankingModuleGuard, RequireBankingModule } from "../../auth/banking-module.guard";
import { BankCustomerAuthGuard, type BankCustomerRequest } from "./bank-customer-auth.guard";
import { dboClientIp } from "./dbo-auth-rate-limit";
import { DboAuthService } from "./dbo-auth.service";

class OtpRequestDto {
  @IsString()
  identifier!: string;

  @IsEnum(["RETAIL", "CORPORATE"] as const)
  channel!: "RETAIL" | "CORPORATE";
}

class OtpVerifyDto extends OtpRequestDto {
  @IsString()
  code!: string;
}

class AsanCallbackDto extends OtpRequestDto {
  @IsString()
  transactionId!: string;
}

@ApiTags("dbo-auth")
@ApiBearerAuth("service-token")
@UseGuards(BankAuthGuard, BankingModuleGuard)
@RequireBankingModule("banking_dbo")
@Controller("dbo/auth")
export class DboAuthController {
  constructor(private readonly auth: DboAuthService) {}

  @Post("otp/request")
  @HttpCode(202)
  otpRequest(@Req() req: BankAuthRequest, @Body() dto: OtpRequestDto) {
    return this.auth.requestOtp(dto.identifier, dto.channel, { ip: dboClientIp(req) });
  }

  @Post("otp/verify")
  otpVerify(@Req() req: BankAuthRequest, @Body() dto: OtpVerifyDto) {
    return this.auth.verifyOtp({ ...dto, ip: dboClientIp(req) });
  }

  @Post("asan/challenge")
  asanChallenge(@Req() req: BankAuthRequest, @Body() dto: OtpRequestDto) {
    return this.auth.startAsanChallenge(dto.identifier, dto.channel, { ip: dboClientIp(req) });
  }

  @Post("asan/callback")
  asanCallback(@Req() req: BankAuthRequest, @Body() dto: AsanCallbackDto) {
    return this.auth.completeAsanCallback({ ...dto, ip: dboClientIp(req) });
  }

  @Post("logout")
  logout() {
    return { ok: true };
  }

  @Get("me")
  @UseGuards(BankCustomerAuthGuard)
  me(@Req() req: BankCustomerRequest) {
    return this.auth.me(req.customerAuth.sub);
  }
}
