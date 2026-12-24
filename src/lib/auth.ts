import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import prisma from './prisma';
import { getToken } from 'next-auth/jwt';

export const authOptions: NextAuthOptions = {
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    CredentialsProvider({
      id: 'owner-role-switch',
      name: 'Owner Role Switch',
      credentials: {
        targetRole: { label: 'Target role', type: 'text' },
      },
      async authorize(credentials, req) {
        const secret = process.env.NEXTAUTH_SECRET || 'aurex-clinical-exercise-super-secret-key-2026';
        const currentToken = await getToken({ req: req as any, secret });
        if (currentToken?.role !== 'OWNER') {
          throw new Error('Only an authenticated Owner can switch roles without a password');
        }

        const targetRole = credentials?.targetRole;
        if (targetRole !== 'MANAGER' && targetRole !== 'RECEPTIONIST') {
          throw new Error('Invalid target role');
        }

        const targetEmail = targetRole === 'MANAGER'
          ? 'manager@aurex.com'
          : 'receptionist@aurex.com';
        const targetUser = await prisma.user.findUnique({
          where: { email: targetEmail },
        });

        if (!targetUser || !targetUser.active || targetUser.role !== targetRole) {
          throw new Error('Target role account is unavailable');
        }

        return {
          id: targetUser.id,
          name: targetUser.name,
          email: targetUser.email,
          role: targetUser.role,
          specialistId: targetUser.specialistId,
          clientId: targetUser.clientId,
        } as any;
      },
    }),
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email', placeholder: 'staff@aurex.com' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Please enter your email and password');
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
        });

        if (!user || !user.active) {
          throw new Error('Invalid email or account is inactive');
        }

        const isMatch = await bcrypt.compare(credentials.password, user.passwordHash);
        if (!isMatch) {
          throw new Error('Invalid password');
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          specialistId: user.specialistId,
          clientId: user.clientId,
        } as any;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
        token.specialistId = (user as any).specialistId;
        token.clientId = (user as any).clientId;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id as string;
        (session.user as any).role = token.role as string;
        (session.user as any).specialistId = token.specialistId as string | undefined;
        (session.user as any).clientId = token.clientId as string | undefined;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  secret: process.env.NEXTAUTH_SECRET || 'aurex-clinical-exercise-super-secret-key-2026',
};
