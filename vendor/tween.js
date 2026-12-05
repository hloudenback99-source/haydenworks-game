/**
 * Tween.js - Licensed under the MIT license
 * https://github.com/tweenjs/tween.js
 * ----------------------------------------------
 * See https://github.com/tweenjs/tween.js/graphs/contributors for the full list of contributors.
 * Thank you all, you're awesome!
 *
 * VENDORED EXTRACT (HWGame, v26): this file carries the Easing
 * module of @tweenjs/tween.js 23.1.2 (dist/tween.umd.js),
 * reproduced verbatim in behavior from the published build. The
 * Tween and Group runner classes are NOT vendored: JS-SURVEY-2
 * marked the Easing functions as the guaranteed keep, separable
 * from the runner by design, and HWGame drives them with its
 * own retargeting runner in game.js (the cinematic zoom). The
 * full MIT license text lives in vendor/licenses/tweenjs-LICENSE.
 * In the browser this file sets window.TweenEasing; in Node it
 * is module.exports.
 */
(function (global) {
  "use strict";

  var Easing = Object.freeze({
    Linear: Object.freeze({
      None: function (amount) { return amount; },
      In: function (amount) { return amount; },
      Out: function (amount) { return amount; },
      InOut: function (amount) { return amount; }
    }),
    Quadratic: Object.freeze({
      In: function (amount) { return amount * amount; },
      Out: function (amount) { return amount * (2 - amount); },
      InOut: function (amount) {
        if ((amount *= 2) < 1) return 0.5 * amount * amount;
        return -0.5 * (--amount * (amount - 2) - 1);
      }
    }),
    Cubic: Object.freeze({
      In: function (amount) { return amount * amount * amount; },
      Out: function (amount) { return --amount * amount * amount + 1; },
      InOut: function (amount) {
        if ((amount *= 2) < 1) return 0.5 * amount * amount * amount;
        return 0.5 * ((amount -= 2) * amount * amount + 2);
      }
    }),
    Quartic: Object.freeze({
      In: function (amount) { return amount * amount * amount * amount; },
      Out: function (amount) { return 1 - --amount * amount * amount * amount; },
      InOut: function (amount) {
        if ((amount *= 2) < 1) return 0.5 * amount * amount * amount * amount;
        return -0.5 * ((amount -= 2) * amount * amount * amount - 2);
      }
    }),
    Quintic: Object.freeze({
      In: function (amount) { return amount * amount * amount * amount * amount; },
      Out: function (amount) { return --amount * amount * amount * amount * amount + 1; },
      InOut: function (amount) {
        if ((amount *= 2) < 1) return 0.5 * amount * amount * amount * amount * amount;
        return 0.5 * ((amount -= 2) * amount * amount * amount * amount + 2);
      }
    }),
    Sinusoidal: Object.freeze({
      In: function (amount) { return 1 - Math.sin(((1.0 - amount) * Math.PI) / 2); },
      Out: function (amount) { return Math.sin((amount * Math.PI) / 2); },
      InOut: function (amount) { return 0.5 * (1 - Math.sin(Math.PI * (0.5 - amount))); }
    }),
    Exponential: Object.freeze({
      In: function (amount) { return amount === 0 ? 0 : Math.pow(1024, amount - 1); },
      Out: function (amount) { return amount === 1 ? 1 : 1 - Math.pow(2, -10 * amount); },
      InOut: function (amount) {
        if (amount === 0) return 0;
        if (amount === 1) return 1;
        if ((amount *= 2) < 1) return 0.5 * Math.pow(1024, amount - 1);
        return 0.5 * (-Math.pow(2, -10 * (amount - 1)) + 2);
      }
    }),
    Circular: Object.freeze({
      In: function (amount) { return 1 - Math.sqrt(1 - amount * amount); },
      Out: function (amount) { return Math.sqrt(1 - --amount * amount); },
      InOut: function (amount) {
        if ((amount *= 2) < 1) return -0.5 * (Math.sqrt(1 - amount * amount) - 1);
        return 0.5 * (Math.sqrt(1 - (amount -= 2) * amount) + 1);
      }
    }),
    Elastic: Object.freeze({
      In: function (amount) {
        if (amount === 0) return 0;
        if (amount === 1) return 1;
        return -Math.pow(2, 10 * (amount - 1)) * Math.sin((amount - 1.1) * 5 * Math.PI);
      },
      Out: function (amount) {
        if (amount === 0) return 0;
        if (amount === 1) return 1;
        return Math.pow(2, -10 * amount) * Math.sin((amount - 0.1) * 5 * Math.PI) + 1;
      },
      InOut: function (amount) {
        if (amount === 0) return 0;
        if (amount === 1) return 1;
        amount *= 2;
        if (amount < 1) return -0.5 * Math.pow(2, 10 * (amount - 1)) * Math.sin((amount - 1.1) * 5 * Math.PI);
        return 0.5 * Math.pow(2, -10 * (amount - 1)) * Math.sin((amount - 1.1) * 5 * Math.PI) + 1;
      }
    }),
    Back: Object.freeze({
      In: function (amount) {
        var s = 1.70158;
        return amount === 1 ? 1 : amount * amount * ((s + 1) * amount - s);
      },
      Out: function (amount) {
        var s = 1.70158;
        return amount === 0 ? 0 : --amount * amount * ((s + 1) * amount + s) + 1;
      },
      InOut: function (amount) {
        var s = 1.70158 * 1.525;
        if ((amount *= 2) < 1) return 0.5 * (amount * amount * ((s + 1) * amount - s));
        return 0.5 * ((amount -= 2) * amount * ((s + 1) * amount + s) + 2);
      }
    }),
    Bounce: Object.freeze({
      In: function (amount) { return 1 - Easing.Bounce.Out(1 - amount); },
      Out: function (amount) {
        if (amount < 1 / 2.75) return 7.5625 * amount * amount;
        else if (amount < 2 / 2.75) return 7.5625 * (amount -= 1.5 / 2.75) * amount + 0.75;
        else if (amount < 2.5 / 2.75) return 7.5625 * (amount -= 2.25 / 2.75) * amount + 0.9375;
        else return 7.5625 * (amount -= 2.625 / 2.75) * amount + 0.984375;
      },
      InOut: function (amount) {
        if (amount < 0.5) return Easing.Bounce.In(amount * 2) * 0.5;
        return Easing.Bounce.Out(amount * 2 - 1) * 0.5 + 0.5;
      }
    }),
    generatePow: function (power) {
      if (power === void 0) { power = 4; }
      power = power < Number.EPSILON ? Number.EPSILON : power;
      power = power > 10000 ? 10000 : power;
      return {
        In: function (amount) { return Math.pow(amount, power); },
        Out: function (amount) { return 1 - Math.pow((1 - amount), power); },
        InOut: function (amount) {
          if (amount < 0.5) return Math.pow((amount * 2), power) / 2;
          return (1 - Math.pow((2 - amount * 2), power)) / 2 + 0.5;
        }
      };
    }
  });

  if (typeof module !== "undefined" && module.exports) module.exports = Easing;
  else global.TweenEasing = Easing;
})(typeof window !== "undefined" ? window : globalThis);
