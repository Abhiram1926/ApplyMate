import { useEffect, useRef, useState } from 'react'
import { cn } from '../../utils/cn'

/*
  Fades its content up the first time it scrolls into view.
    <Reveal delay={120}>...</Reveal>     <Reveal as="li">...</Reveal>
  Without IntersectionObserver (old browsers, tests) the content is simply shown.
  Reduced-motion users get the global 1ms transition from index.css, so nothing moves.
*/
export default function Reveal({ as: Tag = 'div', delay = 0, className, style, children, ...rest }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(() => typeof window === 'undefined' || !('IntersectionObserver' in window))

  useEffect(() => {
    if (shown || !ref.current) return undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [shown])

  return (
    <Tag
      ref={ref}
      style={{ transitionDelay: shown ? `${delay}ms` : '0ms', ...style }}
      className={cn(
        'transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
        shown ? 'translate-y-0 opacity-100 blur-none' : 'translate-y-6 opacity-0 blur-[3px]',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  )
}
