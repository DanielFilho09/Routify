import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OrganizationService {
  constructor(private prisma: PrismaService) {}

  async createOrganization(userId: string, name: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.organizationId) {
      throw new BadRequestException('User already belongs to an organization');
    }

    // Create the organization
    const org = await this.prisma.organization.create({
      data: {
        name,
        ownerId: userId,
      },
    });

    // Update user's organizationId and set role to ADMIN
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        organizationId: org.id,
        role: 'ADMIN',
      },
    });

    return org;
  }

  async inviteUser(adminId: string, orgId: string, email: string) {
    const targetEmail = email.trim().toLowerCase();

    // Verify target user exists, or create them
    let targetUser = await this.prisma.user.findUnique({
      where: { email: targetEmail },
    });

    if (!targetUser) {
      targetUser = await this.prisma.user.create({
        data: {
          email: targetEmail,
          name: targetEmail.split('@')[0],
          role: 'USER',
        },
      });
    }

    if (targetUser.organizationId) {
      throw new BadRequestException('User is already a member of an organization');
    }

    // Add user to organization
    const updatedUser = await this.prisma.user.update({
      where: { id: targetUser.id },
      data: {
        organizationId: orgId,
        role: 'USER', // Add as regular USER
      },
    });

    return {
      message: 'User successfully added to organization',
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
      },
    };
  }

  async getMembers(orgId: string) {
    return this.prisma.user.findMany({
      where: { organizationId: orgId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
  }

  async removeMember(adminId: string, orgId: string, memberId: string) {
    if (adminId === memberId) {
      throw new BadRequestException('Admin cannot remove themselves from the organization');
    }

    const member = await this.prisma.user.findUnique({
      where: { id: memberId },
    });

    if (!member || member.organizationId !== orgId) {
      throw new NotFoundException('Member not found in this organization');
    }

    // Remove from organization
    await this.prisma.user.update({
      where: { id: memberId },
      data: {
        organizationId: null,
        role: 'USER',
      },
    });

    return { message: 'Member successfully removed' };
  }
}
