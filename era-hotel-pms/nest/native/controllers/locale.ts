import { Controller, HttpCode, HttpException, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { ERA_I18N_COOKIE, eraLocaleCookieOptions, isLocale } from "@era/i18n-common";
import { cookieSeconds } from "../../bridge";

const schema = z.object({
  locale: z.string(),
});

@Controller()
export class LocaleController {
  @Post("api/locale")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Res({ passthrough: true }) httpRes: Response) {
    const body = schema.parse(httpReq.body);
    if (!isLocale(body.locale)) {
      throw new HttpException({ error: "Unsupported locale" }, 400);
    }
    const opts = eraLocaleCookieOptions();
    cookieSeconds(httpRes, ERA_I18N_COOKIE, body.locale, opts.maxAge, { secure: opts.secure });
    cookieSeconds(httpRes, "NEXT_LOCALE", body.locale, opts.maxAge, { httpOnly: false, secure: opts.secure });
    return { ok: true, locale: body.locale };
  }
}
