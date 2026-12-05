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
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <MamaCareIcon className={compact ? 'w-9 h-9 shrink-0' : 'w-10 h-10 sm:w-11 sm:h-11 shrink-0'} />
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 132 42"
        fill="none"
        aria-hidden="true"
        className={`${hideWordmarkOnMobile ? 'hidden sm:block' : 'block'} ${
          compact ? 'h-8 w-auto' : 'h-9 sm:h-10 w-auto'
        }`}
      >
        <text
          x="0"
          y="23"
          fontFamily='"Fraunces", Georgia, "Times New Roman", serif'
          fontSize="22"
          fontWeight="600"
          letterSpacing="-0.01em"
        >
          <tspan className="fill-[#2C3E5C] dark:fill-[#FAF6F1]">Mama</tspan>
          <tspan className="fill-[#C98582] dark:fill-[#D4918F]">Care</tspan>
        </text>
        <text
          x="1"
          y="37"
          fontFamily='"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif'
          fontSize="8.5"
          fontWeight="600"
          letterSpacing="0.28em"
          className="fill-[#6B7F99] dark:fill-[#B5C7DC]"
        >
          UGANDA
        </text>
      </svg>
    </span>
  );
}
