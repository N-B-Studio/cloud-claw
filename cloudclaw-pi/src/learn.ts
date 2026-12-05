/**
 * 独立的事件生命周期实验：不使用 Pi、RxJS 或 LLM。
 * 运行：node --import tsx main.ts
 * Node 24 也可以直接运行：node main.ts
 */
import { setTimeout as delay } from "node:timers/promises";

type Outcome = "completed" | "cancelled" | "failed";

type AgentEvent =
  | { type: "agent_start"; task: string }
  | { type: "step"; number: number }
  | { type: "agent_completed"; result: string }
  | { type: "agent_cancelled"; reason: string }
  | { type: "agent_end"; outcome: Outcome };

type Listener = (event: AgentEvent) => void;

class Agent {
  private listeners = new Map<number, Listener>();
  private nextId = 1;
  private controller: AbortController | undefined;

  get listenerCount(): number {
    return this.listeners.size;
  }

  subscribe(listener: Listener): () => void {
    const id = this.nextId++;

    // 注册：这里只保存函数，不调用它。
    this.listeners.set(id, listener);

    // 返回另一个函数。现在只创建它，不执行删除。
    // 闭包记住 this 和本次注册的 id。
    return () => {
      this.listeners.delete(id);
      // 重复调用也没关系：Map.delete 对不存在的 key 不做任何操作。
    };
  }

  private emit(event: AgentEvent): void {
    // 取快照：本次通知期间新注册的 listener，从下次事件开始接收。
    for (const [id, listener] of [...this.listeners]) {
      // 如果某个回调刚被取消，就跳过它。
      if (!this.listeners.has(id)) continue;

      try {
        listener(event); // 真正调用回调的位置！
      } catch (error) {
        // 本例选择隔离观察者错误，避免一个显示回调打断整个任务。
        console.error("Listener failed:", error);
      }
    }
  }

  cancel(reason = "User cancelled"): void {
    // 取消任务，不删除任何 listener。
    this.controller?.abort(new Error(reason));
  }

  async run(task: string): Promise<void> {
    if (this.controller) throw new Error("Agent is already running");

    const controller = new AbortController();
    this.controller = controller;
    let outcome: Outcome = "failed";

    try {
      this.emit({ type: "agent_start", task });

      for (let number = 1; number <= 2; number++) {
        controller.signal.throwIfAborted();
        this.emit({ type: "step", number });

        // 模拟异步工作，支持合作式取消。
        await delay(300, undefined, { signal: controller.signal });
      }

      outcome = "completed";
      this.emit({ type: "agent_completed", result: `${task}: finished` });
    } catch (error) {
      if (!controller.signal.aborted) throw error;

      outcome = "cancelled";
      const reason: unknown = controller.signal.reason;
      this.emit({
        type: "agent_cancelled",
        reason: reason instanceof Error ? reason.message : String(reason),
      });
    } finally {
      this.emit({ type: "agent_end", outcome });
      this.controller = undefined;
    }
  }
}

async function main() {
  const agent = new Agent();

  // 第一阶段：注册两个观察者。
  console.log("\n=== 1. 注册 A、B：注册本身不会触发回调 ===");

  const unsubscribeA = agent.subscribe((event) => {
    console.log("  A 收到:", event);
  });

  const unsubscribeB = agent.subscribe((event) => {
    console.log("  B 收到:", event);
  });

  console.log("观察者数量:", agent.listenerCount); // 2
  await agent.run("Task 1"); // A、B 都收到整套事件。

  // 第二阶段：只取消 A 的订阅，不取消 Agent 或 B。
  console.log("\n=== 2. 取消 A 的订阅；重复取消也安全 ===");
  unsubscribeA();
  unsubscribeA();
  console.log("观察者数量:", agent.listenerCount); // 1

  // 第三阶段：增加一个观察者，通过事件取消任务。
  console.log("\n=== 3. 第一步时取消任务：B 仍收到取消和结束事件 ===");
  const unsubscribeCanceller = agent.subscribe((event) => {
    if (event.type === "step" && event.number === 1) {
      console.log("  控制回调: 调用 agent.cancel()");
      agent.cancel("Stop at step 1");
    }
  });

  await agent.run("Task 2");
  console.log("取消任务后的观察者数量:", agent.listenerCount); // 2：没有自动退订。

  // 第四阶段：所有观察者退出，任务仍能运行。
  console.log("\n=== 4. 全部取消订阅，但仍然运行 Task 3 ===");
  unsubscribeB();
  unsubscribeCanceller();
  console.log("观察者数量:", agent.listenerCount); // 0

  await agent.run("Task 3");
  console.log("Task 3 正常完成，只是没有观察者打印事件。");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
