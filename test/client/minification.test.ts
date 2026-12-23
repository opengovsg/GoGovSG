import webpack from 'webpack'
import createConfig from '../../webpack.config'

type GetState = (payload: unknown, props: unknown, tag: number) => unknown

// Mirrors getStateFromUpdate in react-dom 17: `next` is reassigned in a case
// reached by fallthrough. Dropping that assignment blanks the whole app.
const SOURCE = `
  globalThis.getState = function (payload, props, tag) {
    var state = null, next, value = 0, update = { tag: tag, payload: payload };
    a: {
      next = props;
      switch (update.tag) {
        case 1:
          value = update.payload;
          if ("function" === typeof value) { state = value.call(null, state, next); break a }
          state = value;
          break a;
        case 3:
          value = value & -4097 | 64;
        case 0:
          value = update.payload;
          next = "function" === typeof value ? value.call(null, state, next) : value;
          if (null === next || void 0 === next) break a;
          state = Object.assign({}, state, next);
          break a;
        case 2:
          state = 2;
      }
    }
    return state;
  }
`

const buildWithAppMinifier = async (source: string): Promise<string> => {
  const [{ target, optimization }] = createConfig()
  const compiler = webpack({
    mode: 'production',
    target,
    optimization,
    entry: `data:text/javascript,${encodeURIComponent(source)}`,
    output: { filename: 'bundle.js' },
  } as webpack.Configuration)

  // Keep the output in memory
  compiler.hooks.shouldEmit.tap('minification-test', () => false)

  return new Promise((resolve, reject) => {
    compiler.run((error, stats) => {
      if (error || !stats || stats.hasErrors()) {
        reject(error ?? new Error(stats?.toString()))
        return
      }

      resolve(stats.compilation.assets['bundle.js'].source().toString())
    })
  })
}

describe('production minification', () => {
  test('keeps assignments reached by switch fallthrough', async () => {
    const scope = {} as { getState: GetState }
    const code = await buildWithAppMinifier(SOURCE)
    // eslint-disable-next-line no-new-func
    new Function('globalThis', code)(scope)

    const payload = { element: 'app' }
    expect(scope.getState(payload, null, 0)).toEqual(payload)
    expect(scope.getState(payload, null, 3)).toEqual(payload)
  }, 30_000)
})
