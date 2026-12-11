import VerifyQueueSkeleton from "./VerifyQueueSkeleton";

export default function VerifyQueueLoading() {
  return (
    <main className="min-h-[calc(100dvh-3.5rem)] verify-studio-shell bg-transparent relative transition-colors duration-500 flex flex-col">
      <div className="flex-1 min-h-0 flex flex-col max-w-[1600px] w-full mx-auto px-3 sm:px-4 lg:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-4 relative z-10">
        <VerifyQueueSkeleton />
      </div>
    </main>
  );
}
