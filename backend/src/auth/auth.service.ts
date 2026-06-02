import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { OAuth2Client } from 'google-auth-library';

const client = new OAuth2Client();

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async authenticateGoogle(token: string, fallbackName?: string) {
    let email: string;
    let name: string;

    // Check if it is a mock token for local testing
    if (token.startsWith('mock_') || token.includes('@')) {
      email = token.replace('mock_', '').trim().toLowerCase();
      name = fallbackName || email.split('@')[0];
    } else {
      try {
        const ticket = await client.verifyIdToken({
          idToken: token,
          audience: process.env.GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        if (!payload || !payload.email) {
          throw new UnauthorizedException('Invalid Google token payload');
        }
        email = payload.email.toLowerCase();
        name = payload.name || email.split('@')[0];
      } catch (err: any) {
        throw new UnauthorizedException(`Google Auth failed: ${err.message}`);
      }
    }

    // Find or create user
    let user = await this.prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          name,
          role: 'ADMIN', // The user who creates their account is an ADMIN by default
        },
        include: { organization: true },
      });
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
    };

    return {
      token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      },
    };
  }
}
