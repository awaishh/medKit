/** On a computer the app sits in a phone-sized frame; on a real phone it fills the screen. */
export default function Phone({ children }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#1f2023] sm:py-6">
      <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-[#141414] sm:h-[844px] sm:max-h-[calc(100dvh-3rem)] sm:w-[390px] sm:rounded-[32px] sm:shadow-[0_30px_80px_rgba(0,0,0,0.55)] sm:ring-1 sm:ring-white/10">
        {children}
      </div>
    </div>
  );
}
