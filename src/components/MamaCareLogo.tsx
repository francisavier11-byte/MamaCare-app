export function MamaCareIcon({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden bg-[#F4EEE7] border border-[#E6DED5] dark:border-[#6B7F99]/40 ${className}`}
    >
      <img
        src="/favicon.ico"
        alt=""
        aria-hidden="true"
        className="w-full h-full object-cover scale-[1.47] pointer-events-none select-none"
      />
    </span>
  );
}

export function MamaCareLogo({
  compact = false,
  hideWordmarkOnMobile = true,
}: {
  compact?: boolean;
  hideWordmarkOnMobile?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2.5 shrink-0 select-none">
      <MamaCareIcon
        className={
          compact
            ? 'w-8 h-8 sm:w-9 sm:h-9 shrink-0'
            : 'w-8 h-8 sm:w-11 sm:h-11 shrink-0'
        }
      />
      <span className="inline-flex flex-col leading-none">
        <span
          className={`font-display font-semibold tracking-[-0.01em] text-[#2C3E5C] dark:text-[#8FAACB] leading-none whitespace-nowrap ${
            compact ? 'text-[19px] sm:text-[21px]' : 'text-[20px] sm:text-[22px]'
          }`}
        >
          MamaCare
        </span>
        <span
          className={`${
            hideWordmarkOnMobile ? 'hidden sm:block print:block' : 'block'
          } font-sans text-[8.5px] font-semibold tracking-[0.28em] text-[#6B7F99] dark:text-[#B5C7DC] leading-none mt-1 whitespace-nowrap`}
        >
          UGANDA
        </span>
      </span>
    </span>
  );
}
