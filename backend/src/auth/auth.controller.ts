import { Controller, Post, Body } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('google')
  async googleAuth(@Body() body: { credential: string; name?: string }) {
    return this.authService.authenticateGoogle(body.credential, body.name);
  }
}
