import { Fragment, createElement, forwardRef } from 'react'

// Test double for framer-motion: renders plain DOM elements and no animations,
// so panels open and close instantly and jsdom does not need layout support.
const MOTION_ONLY_PROPS = new Set([
  'initial',
  'animate',
  'exit',
  'transition',
  'layout',
  'layoutId',
  'whileHover',
  'whileTap',
  'whileFocus',
  'variants',
  'custom',
  'layoutDependency',
])

const cache = new Map()

function motionElement(tag) {
  return forwardRef(function MotionElement({ children, ...props }, ref) {
    const domProps = Object.fromEntries(
      Object.entries(props).filter(([name]) => !MOTION_ONLY_PROPS.has(name)),
    )
    return createElement(tag, { ...domProps, ref }, children)
  })
}

// eslint-disable-next-line react-refresh/only-export-components
export const motion = new Proxy(
  {},
  {
    get(_target, tag) {
      if (!cache.has(tag)) cache.set(tag, motionElement(tag))
      return cache.get(tag)
    },
  },
)

export const AnimatePresence = ({ children }) => createElement(Fragment, null, children)
export const MotionConfig = ({ children }) => createElement(Fragment, null, children)
export const LayoutGroup = ({ children }) => createElement(Fragment, null, children)