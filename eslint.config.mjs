// @ts-check
import antfu from '@antfu/eslint-config'

export default antfu(
  {
    ignores: [
      'temp/**',
      'src/generated/**',
    ],
  },
  {
    rules: {
      // overrides
    },
  },
)
