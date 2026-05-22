// Author: Gowtham Gokana | 2024
"use client"
import { api } from '@/convex/_generated/api';
import { useConvex, useMutation } from 'convex/react';
import { useParams, useRouter } from 'next/navigation'
import React, { useContext, useEffect, useState } from 'react'
import Script from './_components/Script';
import UploadFiles from './_components/UploadFiles';
import AvatarList from './_components/AvatarList';
import VoiceList from './_components/VoiceList';
import { Button } from '@/components/ui/button';
import { LoaderCircle, Sparkles } from 'lucide-react';
import axios from 'axios';
import { UserDetailContext } from '@/context/UserDetailContext';
import { toast } from 'sonner';

function CreateVideo() {
    const { video_id } = useParams();
    const [videoData, setVideoData] = useState();
    const [loading, setLoading] = useState(false);
    const { userDetail, setUserDetail } = useContext(UserDetailContext);
    const createVideoDataEntry = useMutation(api.videoData.updateInitialVideoData);
    const router = useRouter();
    const UpdateUserCredits = useMutation(api.users.updateUserCredits);
    const convex = useConvex();

    useEffect(() => {
        GetVideoData();
    }, [])

    const GetVideoData = async () => {
        const result = await convex.query(api.videoData.GetVideoDataById, {
            vid: video_id
        });
        setVideoData(result);
    }

    const onHandleInputChange = (field, value) => {
        setVideoData(prev => ({
            ...prev,
            [field]: value
        }));
    }

    const GenerateVideo = async () => {
        if (!videoData?.script || !videoData?.avatar?._id || !videoData?.voice?._id) {
            toast('Please select all fields');
            return;
        }

        setLoading(true);

        try {
            // Upload raw files server-side (private key stays on server)
            const rawFiles = videoData?.rawFiles;
            if (rawFiles?.length > 0) {
                const formData = new FormData();
                rawFiles.forEach((file) => formData.append('files', file));
                const uploadRes = await axios.post('/api/upload-assets', formData);
                onHandleInputChange('assets', uploadRes.data.urls);
            }

            // Generate voice
            const voiceRes = await axios.post('/api/create-voice', {
                script: videoData?.script,
                voiceId: videoData?.voice?.voice_id
            });
            onHandleInputChange('voiceUrl', voiceRes.data?.audioUrl);

            // Trigger avatar generation via Inngest
            await axios.post('/api/create-avatar', {
                voiceUrl: voiceRes.data?.audioUrl,
                avatarId: videoData?.avatar?.avatar_id,
                videoRecordId: video_id
            });

            // Deduct credits
            const newCredits = Number(userDetail?.credits) - 10;
            setUserDetail(prev => ({ ...prev, credits: newCredits }));
            await UpdateUserCredits({ credits: newCredits, uid: userDetail?._id });

            router.replace('/workspace');
        } catch (e) {
            toast.error('Video generation failed. Please try again.');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        async function saveDB() {
            if (videoData?.voiceUrl) {
                await createVideoDataEntry({
                    topic: videoData?.topic,
                    scriptVariant: videoData?.scriptVariant,
                    videoDataRecordId: video_id,
                    assets: videoData?.assets,
                    avatar: videoData?.avatar,
                    script: videoData?.script,
                    voice: videoData?.voice,
                    voiceUrl: videoData?.voiceUrl
                });
            }
        }
        saveDB();
    }, [videoData?.voiceUrl])

    return (
        <div>
            <h2 className='font-bold text-2xl'>Create Video Ad</h2>
            <div className='grid grid-cols-1 md:grid-cols-3 mt-8'>
                <div className='md:col-span-2'>
                    <Script videoData={videoData} onHandleInputChange={onHandleInputChange} />
                    <UploadFiles videoData={videoData} onHandleInputChange={onHandleInputChange} />
                    <AvatarList videoData={videoData} onHandleInputChange={onHandleInputChange} />
                    <VoiceList videoData={videoData} onHandleInputChange={onHandleInputChange} />
                    <Button className='mt-5 w-full' onClick={GenerateVideo} disabled={loading}>
                        {loading ? <LoaderCircle className='animate-spin' /> : <Sparkles />}
                        Generate
                    </Button>
                </div>
                <div className='p-4'>
                    <h3 className='font-semibold text-lg mb-2'>Preview</h3>
                    <p className='text-sm text-gray-500'>Your rendered video will appear here once generation is complete.</p>
                </div>
            </div>
        </div>
    )
}

export default CreateVideo