import { UserProfile } from "@clerk/nextjs";
import Breadcrumb from "@/components/Breadcrumbs/Breadcrumb";

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-[970px] space-y-4">
      <Breadcrumb pageName="Account Profile" />
      <div className="flex justify-center overflow-hidden rounded-[10px] bg-white shadow-1 dark:bg-gray-dark dark:shadow-card p-4">
        <UserProfile
          path="/profile"
          routing="path"
        />
      </div>
    </div>
  );
}
