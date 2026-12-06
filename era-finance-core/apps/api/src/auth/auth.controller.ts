import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  Res,
  HttpException,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { JwtPayload } from "jsonwebtoken";
import type { Request, Response } from "express";
import { clientIpFromRequest } from "@era/satellite-kit/auth/client-ip";
import { JwtService } from "@nestjs/jwt";
import { CurrentUser } from "./decorators/current-user.decorator";
import { Public } from "./decorators/public.decorator";
import { AuthService } from "./auth.service";
import { AcceptInviteTokenDto } from "./dto/accept-invite-token.dto";
import { CreateOrgDto } from "./dto/create-org.dto";
import { JoinOrgDto } from "./dto/join-org.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterOrgDto } from "./dto/register-org.dto";
import { RegisterUserDto } from "./dto/register-user.dto";
import { SwitchOrgDto } from "./dto/switch-org.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import type { AuthUser } from "./types/auth-user";
import { ControlPlaneClient } from "../control-plane/control-plane.client";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly jwt: JwtService,
    private readonly controlPlane: ControlPlaneClient,
  ) {}

  private stripRefreshWithExp(out: {
    refreshToken: string;
    accessToken: string;
    user: unknown;
    organizations: unknown;
    access?: unknown;
  }) {
    const { refreshToken: _r, ...rest } = out;
    const decoded = this.jwt.decode(out.accessToken) as JwtPayload | null;
    const expiresAt =
      decoded?.exp != null
        ? new Date(decoded.exp * 1000).toISOString()
        : undefined;
    return { ...rest, expiresAt };
  }

  @Public()
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Post("register-user")
  @ApiOperation({
    summary:
      "Регистрация только пользователя (email, пароль, имя, фамилия); организация — позже POST /auth/organizations",
  })
  async registerUser(
    @Body() dto: RegisterUserDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.auth.registerUser(dto);
    this.auth.setRefreshCookie(res, out.refreshToken);
    const { refreshToken: _r, ...body } = out;
    return body;
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("register")
  @ApiOperation({ summary: "Регистрация организации и владельца + план счетов АР" })
  async register(
    @Body() dto: RegisterOrgDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.auth.register(dto);
    this.auth.setRefreshCookie(res, out.refreshToken);
    const { refreshToken: _r, ...body } = out;
    return body;
  }

  @Public()
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Post("login")
  @ApiOperation({ summary: "Вход, access token в теле, refresh в HttpOnly cookie" })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.auth.login(dto, clientIpFromRequest(req));
    this.auth.setRefreshCookie(res, out.refreshToken);
    const { refreshToken: _r, ...body } = out;
    return body;
  }

  @Public()
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Post("cp-provision")
  @ApiOperation({
    summary:
      "Control-plane SSO ingress: mint a Finance-local session from an Orchestrator access token (provisions local user + org)",
  })
  async cpProvision(
    @Headers("authorization") authorization: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    try {
      const out = await this.auth.provisionFromControlPlane(authorization);
      this.auth.setRefreshCookie(res, out.refreshToken);
      const { refreshToken: _r, ...body } = out;
      return body;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new BadRequestException("Cannot open Finance session");
    }
  }

  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Post("extension/refresh")
  @ApiOperation({
    summary:
      "Extension session: silent refresh (refresh_token_ext) or bootstrap from ERP tab (refresh_token)",
  })
  async extensionRefresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const origin = req.headers.origin as string | undefined;
    const ext = req.cookies?.refresh_token_ext as string | undefined;
    const reg = req.cookies?.refresh_token as string | undefined;
    if (ext) {
      this.auth.assertExtensionOrigin(origin);
      const out = await this.auth.refreshExtensionFromExtCookie(ext);
      this.auth.setExtensionRefreshCookie(res, out.refreshToken);
      return this.stripRefreshWithExp(out);
    }
    if (reg) {
      this.auth.assertWebOrigin(origin);
      const out = await this.auth.refreshExtensionFromBootstrapCookie(reg);
      this.auth.setExtensionRefreshCookie(res, out.refreshToken);
      return this.stripRefreshWithExp(out);
    }
    throw new UnauthorizedException("Missing refresh credentials");
  }

  @Public()
  @Post("extension/logout")
  @ApiOperation({ summary: "Clear extension refresh cookie (refresh_token_ext)" })
  extensionLogout(@Res({ passthrough: true }) res: Response) {
    this.auth.clearExtensionRefreshCookie(res);
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Post("refresh")
  @ApiOperation({ summary: "Новая пара токенов по refresh cookie" })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = req.cookies?.refresh_token as string | undefined;
    const out = await this.auth.refreshFromCookie(token);
    this.auth.setRefreshCookie(res, out.refreshToken);
    const { refreshToken: _r, ...body } = out;
    return body;
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post("logout")
  @ApiOperation({ summary: "Очистить refresh cookie (access можно отбросить на клиенте)" })
  logout(@Res({ passthrough: true }) res: Response) {
    this.auth.clearRefreshCookie(res);
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Get("me")
  @ApiOperation({ summary: "Текущий пользователь и список организаций" })
  me(
    @CurrentUser() user: AuthUser,
    @Headers("authorization") authorization?: string,
  ) {
    return this.auth.me(
      user.userId,
      user.organizationId,
      user.role,
      authorization,
      user,
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post("organizations")
  @ApiOperation({
    summary: "Создать новую организацию (текущий пользователь — OWNER)",
  })
  async createOrganization(
    @Body() dto: CreateOrgDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.auth.createOrganizationForExistingUser(
      user.userId,
      dto,
    );
    this.auth.setRefreshCookie(res, out.refreshToken);
    const { refreshToken: _r, ...body } = out;
    return body;
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post("switch")
  @ApiOperation({
    summary: "Переключить контекст организации (новый access + refresh JWT)",
  })
  async switchOrganization(
    @Body() dto: SwitchOrgDto,
    @CurrentUser() user: AuthUser,
    @Headers("authorization") authorization: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.auth.switchOrganization(
      user.userId,
      dto.organizationId,
      authorization,
    );
    this.auth.setRefreshCookie(res, out.refreshToken);
    const { refreshToken: _r, ...body } = out;
    return body;
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post("join-org")
  @ApiOperation({ summary: "Запрос на вступление в организацию по VÖEN" })
  joinOrg(
    @Body() dto: JoinOrgDto,
    @CurrentUser() user: AuthUser,
    @Headers("authorization") authorization?: string,
  ) {
    if (!this.controlPlane.rbacProxyEnabled || !authorization) {
      throw new BadRequestException({
        message: "Join-org is handled by ERA Orchestrator (control plane).",
        code: "CONTROL_PLANE_REQUIRED",
      });
    }
    return this.controlPlane.forward({
      method: "POST",
      path: "/auth/join-org",
      body: dto,
      authorization,
    });
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Get("invites")
  @ApiOperation({ summary: "Входящие приглашения по email" })
  pendingInvites(@CurrentUser() user: AuthUser) {
    return this.auth.listInvitesForUser(user.email);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post("invites/:id/accept")
  @ApiOperation({ summary: "Принять приглашение в организацию" })
  acceptInvite(@Param("id") inviteId: string, @CurrentUser() user: AuthUser) {
    return this.auth.acceptInvite(user.userId, user.email, inviteId);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post("invites/accept-by-token")
  @ApiOperation({ summary: "Принять приглашение по invite token" })
  acceptInviteByToken(
    @Body() dto: AcceptInviteTokenDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.auth.acceptInviteByToken(user.userId, user.email, dto.token);
  }
}
