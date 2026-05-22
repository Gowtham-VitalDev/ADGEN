import { inngest } from "@/inngest/client";
import { NextResponse } from "next/server";

export async function POST(req) {
    const { avatarId, voiceUrl, videoRecordId } = await req.json();

    await inngest.send({
        name: "create-avatar",
        data: {
            avatarId,
            voiceUrl,
            videoRecordId
        },
    });

    return NextResponse.json({ message: "Event sent!" });
}