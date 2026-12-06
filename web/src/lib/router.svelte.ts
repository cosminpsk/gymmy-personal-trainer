// Minimal hash router: #/path?query

export interface Route {
  path: string
  params: URLSearchParams
}

function parse(): Route {
  const [path, qs = ''] = (location.hash.slice(1) || '/').split('?')
  return { path, params: new URLSearchParams(qs) }
}

class Router {
  route = $state<Route>(parse())

  constructor() {
    addEventListener('hashchange', () => {
      this.route = parse()
      scrollTo(0, 0)
    })
  }
}

export const router = new Router()

export function go(hash: string) {
  location.hash = hash
}
