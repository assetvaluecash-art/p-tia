class MiddlewareEngine {
  constructor() {
    this.middlewares = [];
  }

  use(fn) {
    this.middlewares.push(fn);
  }

  async run(context) {
    let index = 0;

    const next = async () => {
      const fn = this.middlewares[index];
      index++;
      if (fn) {
        return fn(context, next);
      }
    };

    return next();
  }
}

const middlewareEngine = new MiddlewareEngine();
export default middlewareEngine;
