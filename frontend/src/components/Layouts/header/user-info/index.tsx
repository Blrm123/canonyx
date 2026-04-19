import { UserButton } from "@clerk/nextjs";

export function UserInfo() {
  return (
    <div className="flex items-center">
      <UserButton
        appearance={{
          elements: {
            userButtonAvatarBox: 'size-10 border border-stroke-dark shadow-sm'
          }
        }}
      />
    </div>
  );
}
