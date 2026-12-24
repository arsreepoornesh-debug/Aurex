import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get('clientId');
    const type = searchParams.get('type');

    const where: any = {};
    if (clientId) {
      where.clientId = clientId;
    }
    if (type && type !== 'ALL') {
      where.type = type;
    }

    const assessments = await prisma.assessment.findMany({
      where,
      include: {
        client: { select: { id: true, clientId: true, name: true, phone: true, gender: true, dob: true } },
        specialist: { select: { id: true, name: true, specialization: true, colorCode: true } },
      },
      orderBy: { assessmentDate: 'desc' },
    });

    return NextResponse.json(assessments);
  } catch (err: any) {
    console.error('Error fetching assessments:', err);
    return NextResponse.json({ error: 'Failed to fetch assessments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const {
      clientId,
      specialistId,
      type,
      assessmentDate,
      healthScreening,
      medicalHistory,
      goals,
      baselineMetrics,
      functionalMovement,
      strengthAssessment,
      cardiovascularData,
      clinicalNotes,
    } = body;

    if (!clientId) {
      return NextResponse.json({ error: 'Client ID is required' }, { status: 400 });
    }

    const assessment = await prisma.assessment.create({
      data: {
        clientId,
        specialistId: specialistId || null,
        type: type || 'INITIAL',
        assessmentDate: assessmentDate ? new Date(assessmentDate) : new Date(),
        healthScreening: typeof healthScreening === 'object' ? JSON.stringify(healthScreening) : healthScreening,
        medicalHistory: typeof medicalHistory === 'object' ? JSON.stringify(medicalHistory) : medicalHistory,
        goals: typeof goals === 'object' ? JSON.stringify(goals) : (goals || null),
        baselineMetrics: typeof baselineMetrics === 'object' ? JSON.stringify(baselineMetrics) : baselineMetrics,
        functionalMovement: typeof functionalMovement === 'object' ? JSON.stringify(functionalMovement) : functionalMovement,
        strengthAssessment: typeof strengthAssessment === 'object' ? JSON.stringify(strengthAssessment) : strengthAssessment,
        cardiovascularData: typeof cardiovascularData === 'object' ? JSON.stringify(cardiovascularData) : cardiovascularData,
        clinicalNotes: typeof clinicalNotes === 'object' ? JSON.stringify(clinicalNotes) : (clinicalNotes || null),
      },
      include: {
        client: true,
        specialist: true,
      },
    });

    // Update client status if needed
    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (client && (client.status === 'LEAD' || client.status === 'CONSULTATION' || client.status === 'ASSESSMENT_BOOKED')) {
      await prisma.client.update({
        where: { id: clientId },
        data: { status: 'ACTIVE' },
      });
    }

    return NextResponse.json(assessment, { status: 201 });
  } catch (err: any) {
    console.error('Error creating assessment:', err);
    return NextResponse.json({ error: 'Failed to create assessment' }, { status: 500 });
  }
}


export async function PUT(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { assessmentId, specialistId, assessmentDate, functionalMovement } = body;

    if (!assessmentId) {
      return NextResponse.json({ error: 'Assessment ID is required' }, { status: 400 });
    }

    const existing = await prisma.assessment.findUnique({ where: { id: assessmentId } });
    if (!existing) {
      return NextResponse.json({ error: 'Assessment not found' }, { status: 404 });
    }

    const assessment = await prisma.assessment.update({
      where: { id: assessmentId },
      data: {
        specialistId: specialistId || null,
        assessmentDate: assessmentDate ? new Date(assessmentDate) : existing.assessmentDate,
        functionalMovement: typeof functionalMovement === 'object'
          ? JSON.stringify(functionalMovement)
          : functionalMovement,
      },
      include: {
        client: true,
        specialist: true,
      },
    });

    return NextResponse.json(assessment);
  } catch (err: any) {
    console.error('Error updating movement assessment:', err);
    return NextResponse.json({ error: 'Failed to update assessment' }, { status: 500 });
  }
}
