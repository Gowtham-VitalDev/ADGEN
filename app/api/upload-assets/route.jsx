import ImageKit from "imagekit";
import { NextResponse } from "next/server";

const imageKit = new ImageKit({
    publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL,
});

export async function POST(req) {
    const formData = await req.formData();
    const files = formData.getAll("files");

    const uploadPromises = files.map((file) =>
        file.arrayBuffer().then((buffer) =>
            imageKit.upload({
                file: Buffer.from(buffer),
                fileName: Date.now().toString() + ".png",
                isPublished: true,
            })
        )
    );

    const results = await Promise.all(uploadPromises);
    const urls = results.map((r) => r.url);
    return NextResponse.json({ urls });
}
