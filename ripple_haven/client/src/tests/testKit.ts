/**
 * 테스트 공용 도구 — 프레임워크 없이 쓰는 최소한의 검사 함수
 * 각 *.test.ts 는 TESTS 배열을 export 하고, scripts/runTests.mjs 가 차례로 실행한다.
 */

export interface TestCase {
  name: string;
  run: () => void | Promise<void>;
}

export function Test(list: TestCase[], name: string, run: () => void | Promise<void>): void {
  list.push({ name, run });
}

export function Expect(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(msg);
  }
}

export function ExpectClose(actual: number, expected: number, msg: string): void {
  if (!(Math.abs(actual - expected) < 1e-9)) {
    throw new Error(`${msg}: 기대 ${expected}, 실제 ${actual}`);
  }
}
