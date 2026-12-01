/*
  cn = "class names". Joins CSS classes and skips empty/false values.

    cn('px-4', isActive && 'bg-primary-50', undefined)  ->  'px-4 bg-primary-50'  (when isActive is true)
                                                       ->  'px-4'                 (when isActive is false)
*/
export function cn(...classes) {
  return classes.filter(Boolean).join(' ')
}
