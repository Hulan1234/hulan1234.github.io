"use strict";

function renderBlockEntityLesson(root, returnStep) {
  const paths = {
    registry: "client/renderer/blockentity/BlockEntityRenderers",
    dispatcher: "client/renderer/blockentity/BlockEntityRenderDispatcher",
    item: "world/item/BlockItem",
    level: "world/level/Level",
    renderchunk: "client/renderer/chunk/ChunkRenderDispatcher$RenderChunk",
    chunk: "world/level/chunk/LevelChunk",
    region: "client/renderer/chunk/RenderChunkRegion",
    rebuild: "client/renderer/chunk/ChunkRenderDispatcher$RenderChunk$RebuildTask",
    compiled: "client/renderer/chunk/ChunkRenderDispatcher$CompiledChunk",
    be: "world/level/block/entity/BlockEntity",
    server: "server/level/ServerLevel",
    source: "server/level/ServerChunkCache",
    holder: "server/level/ChunkHolder",
    packet: "network/protocol/game/ClientboundBlockEntityDataPacket",
    client: "client/multiplayer/ClientPacketListener",
    clientchunk: "client/multiplayer/ClientChunkCache",
    clientlevel: "client/multiplayer/ClientLevel",
    renderer: "client/renderer/LevelRenderer",
    buffer: "client/renderer/MultiBufferSource$BufferSource",
    type: "client/renderer/RenderType",
    uploader: "com/mojang/blaze3d/vertex/BufferUploader",
    vbo: "com/mojang/blaze3d/vertex/VertexBuffer"
  };
  const link = (key, name) => {
    const path = paths[key];
    const prefix = path.startsWith("com/") ? "" : "net/minecraft/";
    return `<a href="https://mappings.dev/1.19.4/${prefix}${path}.html"><code>${name}</code></a>`;
  };
  const method = (key, name, explanation) => `<li>${link(key, name)}：${explanation}</li>`;
  const lesson = (title, body, open = false) => `<details${open ? " open" : ""}><summary>${title}</summary><div>${body}</div></details>`;
  const snippet = (s) => `<pre tabindex="0"><code>${s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}</code></pre>`;
  const chain = (...nodes) => `<div class="chain" aria-label="调用与数据交接">${nodes.map(n => `<code>${n}</code>`).join('<span aria-hidden="true">→</span>')}</div>`;
  let saved = false;
  try { saved = localStorage.getItem("mc-render-ber-1.19.4") === "mastered"; } catch {}
  root.innerHTML = `
    <div class="lesson-top"><span class="tag">扩展课 · JAVA 1.19.4 · MOJANG MAPPINGS</span>
    <button type="button" id="ber-master" aria-pressed="false">标记已掌握</button></div>
    <h2 class="lesson-title" tabindex="-1">方块实体怎么画到屏幕上？</h2>
    <p class="lead">以一台「静态外壳 + 动态数字」的售票机为例。外壳可以走原来的地形网格；数字由 <strong>BlockEntityRenderer（BER）</strong> 每帧读取客户端 <strong>BlockEntity（BE）</strong> 的数据来画。</p>
    <p><strong>先区分三件事：</strong><code>BlockEntity#setChanged()</code> 让存档知道要保存；发包让客户端知道数字变了；<code>RenderChunk#setDirty()</code> 让客户端知道区段需要重建。三者不等价。放置创建的是 BE 实例，不会注册新的 BER。</p>
    ${lesson("0 · 放置之前：客户端先注册 BER", `
      <p><strong>按类型注册，不是按坐标注册。</strong> 先有共同端注册好的 <code>BlockEntityType</code>，客户端初始化再把它关联到 renderer 工厂；专用服务端不加载客户端 renderer 类。</p>
      <ol>
      ${method("registry","BlockEntityRenderers.register(type, provider)","在 Fabric 客户端入口注册工厂；1.19.4 的对应 Fabric API 将此原版方法设为可供模组访问。")}
      ${method("dispatcher","BlockEntityRenderDispatcher.onResourceManagerReload()","经 BlockEntityRenderers.createEntityRenderers() 建立类型到 renderer 的映射；资源重载可重建映射。")}
      </ol>
      <p>同一种类型的多个 BE 可以共用同一个 renderer；每台机器的数字、计时器等实例状态放在 BE，不放在共享 renderer 字段。</p>
      ${snippet("public void onInitializeClient() {\n    BlockEntityRenderers.register(ModBlockEntities.TICKET_MACHINE,\n            TicketMachineRenderer::new);\n}")}`,true)}
    ${lesson("A · 第一次放置：从服务端确认到区段收集", `
      ${chain("BlockItem.place","LevelChunk.setBlockState","newBlockEntity","客户端区段重建","收集 BE 引用")}
      <ol>
      ${method("item","BlockItem.place()","服务端确认放置后，placeBlock() 通过 Level.setBlock() 写入 BlockState。对于自定义方块，用 BaseEntityBlock 实现 newBlockEntity(pos, state)。若静态外壳用 JSON 模型，还要让 getRenderShape() 返回 MODEL，因为 BaseEntityBlock 默认是 INVISIBLE。")}
      ${method("chunk","LevelChunk.setBlockState()","新状态有 BE 且尚无对应实例时，调用 newBlockEntity()，再 addAndRegisterBlockEntity()。这里登记的是区块里的 BE 实例，不是登记 BER。")}
      ${method("client","ClientPacketListener.handleBlockUpdate() / handleChunkBlocksUpdate()","已加载区块可走单块或区段更新。ClientLevel.setServerVerifiedBlockState() 应用或确认 BlockState；客户端也有自己的 BE 实例，不共享服务器上的 Java 对象。")}
      <li>${link("level","Level.setBlock()")} 在客户端发现状态确实变化时，经 ${link("clientlevel","ClientLevel.setBlocksDirty() / sendBlockUpdated()")} 通知 ${link("renderer","LevelRenderer.setBlockDirty()")}，通过 ViewArea 将相关区段交给 ${link("renderchunk","RenderChunk.setDirty()")}；若已做过客户端预测，服务端确认时不一定再发生一次实际状态变化。</li>
      ${method("rebuild","RebuildTask.compile() → handleBlockEntity()","区段重建扫描 state.hasBlockEntity() 的位置，通过 RenderChunkRegion.getBlockEntity() 找 BE，再用 dispatcher 按 BE 的类型找 renderer；存在才收进编译结果。")}
      ${method("compiled","CompiledChunk.getRenderableBlockEntities()","普通 BER 实例从可见区段的列表进入每帧渲染；shouldRenderOffScreen(be) 为 true 的实例另被登记到全局列表，还不是取消所有距离等检查。")}
      </ol>
      <p><strong>进区块时的另一条起点：</strong>${link("client","handleLevelChunkWithLight()")} → ${link("clientchunk","ClientChunkCache.replaceWithPacketData()")} → ${link("chunk","LevelChunk.replaceWithPacketData()")}。客户端先装区块状态，再匹配该坐标的 BE 类型并应用初始 <code>getUpdateTag()</code>；接着同样由区段编译收集。初始同步不等于之后每次字段变化都自动同步。</p>`,true)}
    ${lesson("B · NBT 更新：从服务端字段到客户端 BE", `
      ${chain("改服务端字段","setChanged + 通知同步","BE 数据包","客户端 load(tag)","下一帧读新字段")}
      <ol>
      ${method("be","BlockEntity#setChanged()","标记所在区块需要保存；不是网络包，也不等于调用 RenderChunk#setDirty()。NBT 是序列化结果；先改 BE 字段，再按需保存和同步。")}
      ${method("server","ServerLevel.sendBlockUpdated(pos, state, state, Block.UPDATE_CLIENTS)","即使 BlockState 没有改，也可以通知跟踪该区块的客户端更新。这个调用与 setChanged() 是两件事。")}
      ${method("holder","ServerChunkCache.blockChanged() → ChunkHolder.broadcastChanges()","先广播 BlockState（可能与原状态一样），再由 broadcastBlockEntityIfNeeded() → broadcastBlockEntity() 检查该位置的 BE。getUpdatePacket() 非空才会广播 BE 数据；仅发 BlockState 不会同步显示字段。")}
      ${method("packet","ClientboundBlockEntityDataPacket.create(this)","默认用 getUpdateTag() 构建数据包；只发送确实需要在客户端显示的数据，不要默认把容器或内部数据全部发过去。")}
      ${method("client","ClientPacketListener.handleBlockEntityData()","在客户端主线程查找这个位置且类型匹配的 BE，将收到的 tag 交给 load(tag)。下一次 BER.render() 读到新字段，不必重新注册 renderer。")}
      </ol>
      <p><strong>动态数字 vs 静态外壳：</strong>数字由 BER 每帧从客户端实例读，单纯数字变动不需要区段重建；若外观依赖 <code>BlockState</code> 的朝向等属性，改状态走地形更新。若模组自定义烘焙网格并直接读取 BE 数据，收到新数据后还要按该实现显式触发渲染区段重建；不要拿 <code>setChanged()</code> 充当客户端标脏。</p>
      <p><strong>Java 片段：</strong>以下放进同一个 BE 类。此例只保存一个显示字段，所以存档和同步可共用最小数据；实际项目若还存其他字段，应避免用一个不完整的同步 NBT 清空客户端状态。</p>
      ${snippet(`private static final String COUNT = "DisplayedCount";
private int displayedCount;

public void setDisplayedCount(int count) {
    if (!(level instanceof ServerLevel server) || displayedCount == count) return;
    displayedCount = count;
    setChanged(); // 存档
    BlockState state = getBlockState();
    server.sendBlockUpdated(worldPosition, state, state, Block.UPDATE_CLIENTS);
}

@Override
protected void saveAdditional(CompoundTag tag) {
    super.saveAdditional(tag);
    tag.putInt(COUNT, displayedCount);
}

@Override
public void load(CompoundTag tag) {
    super.load(tag);
    if (tag.contains(COUNT)) displayedCount = tag.getInt(COUNT);
}

@Override
public CompoundTag getUpdateTag() {
    CompoundTag tag = new CompoundTag();
    tag.putInt(COUNT, displayedCount);
    return tag;
}

@Override
public ClientboundBlockEntityDataPacket getUpdatePacket() {
    return ClientboundBlockEntityDataPacket.create(this);
}`)}`,true)}
    ${lesson("C · 两条路径汇合：从每帧 BER 调用到 GPU", `
      ${chain("LevelRenderer.renderLevel","BlockEntityRenderDispatcher.render","你的 BER.render","VertexConsumer","endBatch → GPU")}
      <ol>
      ${method("renderer","LevelRenderer.renderLevel()","遍历可见区段收集的 BE，以及另行管理的全局 BE 列表；把 PoseStack 移到方块坐标减相机坐标。")}
      ${method("dispatcher","BlockEntityRenderDispatcher.render() → setupAndRender()","按类型查 renderer，检查 BE 已连接到世界、类型与当前 BlockState 匹配，并通过 renderer 的 shouldRender() 距离检查，采样光照并调用 BER.render(be, partialTick, poseStack, buffers, light, overlay)。")}
      <li><strong>自定义 BER 写顶点：</strong>读客户端 <code>be.displayedCount</code>（通常用 getter），再用 <code>buffers.getBuffer(renderType)</code> 得到 <code>VertexConsumer</code>。也可交给字体、模型等助手写顶点。若需要平滑动画，可以按 <code>partialTick</code> 插值；不等同于每帧从 NBT 解析。</li>
      <li><strong>实际提交：</strong>以普通 BER 批次为例，${link("buffer","BufferSource.endBatch()")} → ${link("type","RenderType.end()")} → ${link("uploader","BufferUploader.drawWithShader()")} → ${link("vbo","VertexBuffer.upload() / drawWithShader()")}。写到 <code>VertexConsumer</code> 不代表此刻就出现在屏幕上。</li>
      </ol>
      <p><strong>下断点：</strong>外壳可见、BER 没进 → <code>newBlockEntity</code> → <code>handleBlockEntity</code> → <code>getRenderer</code> → <code>render</code>；BER 已进入、数字不变 → 服务端 setter → <code>getUpdatePacket</code> → 客户端 <code>handleBlockEntityData</code> → 检查 <code>load</code> 后和 BER 里读到的字段。</p>`,true)}
    <section class="notes ber-lab" aria-labelledby="ber-lab-title">
      <h3 id="ber-lab-title">动手跟一次：售票机从 7 变成 8</h3>
      <p>这是双端数据流演示，不是 Minecraft 实机。静态外壳和原课程的九步不受影响。</p>
      <div class="actions">
        <button type="button" id="ber-change">只改字段并 setChanged()</button>
        <button type="button" id="ber-sync">发送并应用 BE 更新包</button>
        <button type="button" id="ber-frame">绘制下一帧</button>
        <button type="button" id="ber-reset">重置演示</button>
      </div>
      <dl class="ber-state">
        <div><dt>服务端 BE</dt><dd id="ber-server"></dd></div>
        <div><dt>客户端 BE</dt><dd id="ber-client"></dd></div>
        <div><dt>屏幕上的数字</dt><dd id="ber-screen"></dd></div>
      </dl>
      <p id="ber-log" role="status"></p>
    </section>
    <form class="quiz" id="ber-quiz">
      <h3>理解题</h3>
      <fieldset><legend>数字没变，但重新进区块后显示正确。最先查哪一段？</legend>
      <label><input type="radio" name="ber-answer" value="register" required>每次放置时是否重新注册了 BER</label>
      <label><input type="radio" name="ber-answer" value="sync" required>服务端发送增量包、客户端应用到 BE 的链路</label>
      <label><input type="radio" name="ber-answer" value="recompile" required>是否每帧重新编译整个区段</label></fieldset>
      <div class="actions"><button class="primary" type="submit">检查答案</button><button type="reset">重新练习</button></div>
      <p class="feedback" id="ber-feedback" role="status"></p>
    </form>
    ${lesson("回到 IVR：九铁闸机怎么分工？", `
      <p><a href="https://github.com/Hulan1234/IVR-Mod/blob/2d182e0df1d0b568006f9c3bd6df056d9ddd0922/common/main/java/net/hulan/ivr/block/BlockKCRTicketBarrier.java#L39-L69">BlockKCRTicketBarrier</a> 用 MTR 映射层的 <code>createBlockEntity()</code> 建立实例；开闸时既更新 <code>OPEN</code> 状态，也在确实由关变开时开始并同步动画。前者是 BlockState 路径，后者是 BE 数据路径。</p>
      <p><a href="https://github.com/Hulan1234/IVR-Mod/blob/2d182e0df1d0b568006f9c3bd6df056d9ddd0922/common/main/java/net/hulan/ivr/render/RenderKCRTicketBarrier.java#L19-L39">RenderKCRTicketBarrier.render()</a> 用客户端 <code>getAnimationAngle(tickDelta)</code> 旋转闸臂，然后把缓存的 CPU 顶点模板 <code>mesh.replay()</code> 到这一帧的 consumer。这不是把闸臂编进地形区段 VBO，也不是动画每帧重建地形。</p>
      <p><strong>断点建议：</strong>先停在 <code>RenderKCRTicketBarrier.render()</code>。没进入就沿 A 路径查实例和注册；进入但不转，就比较两端 <code>animationStartTick</code> 并检查客户端角度；如果提前返回，再看 <code>TicketBarrierMesh.get()</code> 是否为空。</p>`)}
    ${lesson("旧版本怎么查？", `
      <p>本课逐方法链固定为 1.19.4。切到旧版时保留「BE 创建 → 客户端数据 → BER 绘制」的思路，不要原样复制包钩子或注册代码。1.18.2 已有 <code>ClientboundLevelChunkWithLightPacket</code>；1.16.5 初始区块同步从 <code>ClientboundLevelChunkPacket</code> 查起。按自己的 Fabric API 版本选择客户端注册入口。</p>
      <p><a href="https://mappings.dev/1.16.5/net/minecraft/client/multiplayer/ClientPacketListener.html">1.16.5 收包方法</a> · <a href="https://mappings.dev/1.18.2/net/minecraft/client/multiplayer/ClientPacketListener.html">1.18.2 收包方法</a> · <a href="https://maven.fabricmc.net/docs/fabric-api-0.86.1%2B1.19.4/net/fabricmc/fabric/api/client/rendering/v1/BlockEntityRendererRegistry.html">Fabric 1.19.4 注册 API 说明</a></p>`)}
    <div class="pager"><a href="#step-${returnStep}">← 回到上次地形渲染步骤</a><a href="#overview">查看地形渲染路径</a></div>`;
  const el = (id) => root.querySelector("#" + id);
  const master = el("ber-master");
  const paintMaster = () => {
    master.textContent = saved ? "✓ 已掌握" : "标记已掌握";
    master.setAttribute("aria-pressed", String(saved));
    master.classList.toggle("selected", saved);
  };
  master.onclick = () => {
    saved = !saved;
    try { localStorage.setItem("mc-render-ber-1.19.4", saved ? "mastered" : ""); } catch {}
    paintMaster();
  };
  paintMaster();

  let server, client, screen;
  const showState = (message) => {
    el("ber-server").textContent = server;
    el("ber-client").textContent = client;
    el("ber-screen").textContent = screen;
    el("ber-log").textContent = message;
  };
  const reset = () => {
    server = client = screen = 7;
    showState("初次区块同步和首次绘制已完成。先试试只在服务端修改数字。");
  };
  el("ber-change").onclick = () => {
    server = 8;
    showState("服务端区块已标记待保存。本操作不发送数据包；客户端与屏幕保持各自原值。");
  };
  el("ber-sync").onclick = () => {
    client = server;
    showState("客户端 BE 已应用服务端字段；屏幕仍显示上一帧。");
  };
  el("ber-frame").onclick = () => {
    screen = client;
    showState("BER 从客户端 BE 取值并提交到这一帧，不读取服务端字段。");
  };
  el("ber-reset").onclick = reset;
  reset();

  const quiz = el("ber-quiz");
  const feedback = el("ber-feedback");
  quiz.onsubmit = (event) => {
    event.preventDefault();
    const right = new FormData(quiz).get("ber-answer") === "sync";
    feedback.classList.toggle("wrong", !right);
    feedback.textContent = right
      ? "答对了。重进时拿得到初始数据，不代表增量包已发送且客户端已应用。"
      : "再想想：重新进区块后能显示，说明 renderer 和初始同步至少走通了；变化没有及时到客户端。";
  };
  quiz.onreset = () => { feedback.textContent = ""; feedback.classList.remove("wrong"); };
}
