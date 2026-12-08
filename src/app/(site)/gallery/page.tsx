import { ImagePlus } from "lucide-react";
import type { Metadata } from "next";
import GalleryView from "@/components/gallery/GalleryView";
import GalleryTabs from "@/components/gallery/SocialFeed";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { getPhotos } from "@/lib/server-data";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "স্মৃতির গ্যালারি",
  description: "SSC Batch 2K25-এর বন্ধুদের তোলা স্কুলজীবন, রিইউনিয়ন আর ব্যাচ ইভেন্টের ছবি।",
  alternates: { canonical: "/gallery" },
};

const LIMIT = 96;

export default async function GalleryPage() {
  const { data, failed } = await getPhotos(undefined, LIMIT);
  return (
    <div className="container-page py-8 md:py-12">
      <PageHeader
        title="স্মৃতির গ্যালারি"
        description="সদস্যদের পোস্ট ফিডে, আর অ্যাডমিন-অনুমোদিত ছবি আর্কাইভে।"
        actions={
          <Button href="/dashboard/photos" variant="outline" icon={ImagePlus}>
            ছবি পাঠান
          </Button>
        }
      />
      <div className="mt-8">
        <GalleryTabs archive={<GalleryView photos={data} failed={failed} limit={LIMIT} />} />
      </div>
    </div>
  );
}
