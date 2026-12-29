import { NextResponse } from "next/server";
import { restoreFromTrash } from "@/lib/trash";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await restoreFromTrash(id);
    if (!result.ok) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("POST /api/trash/[id]/restore error:", error);
    return NextResponse.json(
      { error: "Không thể khôi phục mục từ thùng rác" },
      { status: 500 }
    );
  }
}
