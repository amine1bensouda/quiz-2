import { NextRequest, NextResponse } from 'next/server';
import { gradeTypedAnswers, type TypedGradeItem } from '@/lib/grade-typed-answers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const rawItems = Array.isArray(body?.items) ? body.items : null;
  if (!rawItems) {
    return NextResponse.json({ error: 'items is required' }, { status: 400 });
  }

  const items: TypedGradeItem[] = rawItems.slice(0, 200).map((item: unknown, index: number) => {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    return {
      id: String(row.id ?? index),
      prompt: String(row.prompt ?? ''),
      expected: String(row.expected ?? ''),
      student: String(row.student ?? ''),
    };
  });

  const grades = await gradeTypedAnswers(items);
  return NextResponse.json({ grades });
}
