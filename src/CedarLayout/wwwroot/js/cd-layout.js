/**
 * Cedar 布局框架 —— 侧栏交互脚本模块。
 *
 * 提供两类能力：
 * 1. 侧栏外点击监听：Blazor 组件无法感知「组件之外」的点击，而主菜单要求点击
 *    侧栏以外区域时退出激活态。虽然可以用全屏透明遮罩实现，但那会吞掉内容区的
 *    首次点击，因此改用 document 级监听判断点击位置，仅在侧栏外时回调 C#。
 * 2. 二级菜单气泡定位：气泡使用 position:fixed 以避开侧栏滚动容器的裁剪，
 *    但 fixed 无法用 CSS 自动对齐父元素，需要在鼠标进入一级项时计算坐标。
 *
 * 该文件为 ES 模块，由组件通过 IJSRuntime 动态 import 后调用，
 * 不挂载到 window，避免污染全局作用域。
 */

/**
 * 已注册的监听器登记表。
 * 统一保存 target / type / handler / options，注销时才能用完全一致的参数移除，
 * 否则 removeEventListener 会因 capture 或选项不匹配而静默失败。
 * @type {Map<number, {target: EventTarget, type: string, handler: Function, options: any}>}
 */
const listeners = new Map();

/** 自增 id 计数器，用于注销时精确定位监听器 */
let nextId = 1;

/**
 * 登记并添加一个 DOM 事件监听。
 * @param {EventTarget} target 事件目标。
 * @param {string} type 事件类型。
 * @param {Function} handler 处理函数。
 * @param {any} options addEventListener 的第三参数（capture 或选项对象）。
 * @returns {number} 监听器 id。
 */
function addListener(target, type, handler, options) {
    target.addEventListener(type, handler, options);

    const id = nextId++;
    listeners.set(id, { target, type, handler, options });
    return id;
}

/**
 * 移除并注销指定 id 的监听器。
 * @param {number} id 注册时返回的监听器 id。
 * @returns {void}
 */
function removeListener(id) {
    const entry = listeners.get(id);

    if (!entry) {
        return;
    }

    entry.target.removeEventListener(entry.type, entry.handler, entry.options);
    listeners.delete(id);
}

/**
 * 注册「点击侧栏外部」监听。
 * @param {object} dotNetRef 指向菜单组件的 DotNetObjectReference，需提供 DeactivateMenuAsync 方法。
 * @param {string} sidebarSelector 侧栏容器的 CSS 选择器，用于判断点击是否落在侧栏内部。
 * @returns {number} 监听器 id，注销时需原样传回。
 */
export function register(dotNetRef, sidebarSelector) {
    const handler = (event) => {
        const target = event.target;

        // event.target 可能是 document 或文本节点，只有 Element 才能做 closest 判断
        if (!(target instanceof Element)) {
            return;
        }

        // 点击落在侧栏内部（含收缩按钮、菜单项）时交给 Blazor 自己的事件处理，不重复回调
        if (target.closest(sidebarSelector)) {
            return;
        }

        // 组件可能已销毁，忽略回调失败，避免控制台出现未处理异常
        dotNetRef.invokeMethodAsync('DeactivateMenuAsync').catch(() => { });
    };

    // 使用捕获阶段：内容区若有元素调用 stopPropagation，冒泡阶段的监听会被跳过
    return addListener(document, 'click', handler, true);
}

/**
 * 注销「点击侧栏外部」监听。组件销毁时必须调用，
 * 否则残留的 document 监听会继续回调已失效的 DotNetObjectReference。
 * @param {number} id register 返回的监听器 id。
 * @returns {void}
 */
export function unregister(id) {
    removeListener(id);
}

/**
 * 注册二级菜单气泡的位置计算。
 *
 * 为什么需要 JS：气泡是 position:fixed 浮层，无法用纯 CSS 对齐到触发它的一级项，
 * 因此鼠标进入一级项时按 getBoundingClientRect 把视口坐标写入 CSS 自定义属性
 * --cd-sub-x / --cd-sub-y，由样式表中的 .cd-nav-sub 读取。
 * 放在 JS 侧计算还有另一个好处：hover 属于纯前端交互，不产生 SignalR 往返延迟。
 *
 * @param {string} navSelector 主菜单容器的 CSS 选择器。
 * @returns {number} 监听器 id；容器不存在时返回 0。
 */
export function attachSubmenuPosition(navSelector) {
    const nav = document.querySelector(navSelector);

    if (!nav) {
        return 0;
    }

    const handler = (event) => {
        const target = event.target;

        if (!(target instanceof Element)) {
            return;
        }

        const item = target.closest('.cd-nav-item');

        if (!item) {
            return;
        }

        const sub = item.querySelector('.cd-nav-sub');

        if (!sub) {
            return;
        }

        const rect = item.getBoundingClientRect();

        // 气泡用 visibility 而非 display 控制显隐，因此隐藏状态下 offsetHeight 依然可读，
        // 这里才能准确判断是否会超出视口底部
        const height = sub.offsetHeight;

        // 贴着侧栏右边缘并留 4px 间隙，避免气泡与侧栏视觉上粘连
        const x = rect.right + 4;
        let y = rect.top;

        // 底部空间不足时整体上移，保证气泡完整落在视口内
        if (y + height > window.innerHeight - 8) {
            y = Math.max(8, window.innerHeight - height - 8);
        }

        item.style.setProperty('--cd-sub-x', `${x}px`);
        item.style.setProperty('--cd-sub-y', `${y}px`);
    };

    // 委托到菜单容器而不是逐个菜单项绑定：菜单项由 Blazor 渲染，增删后无需重新绑定
    return addListener(nav, 'mouseover', handler);
}

/**
 * 注销二级菜单气泡定位监听。
 * @param {number} id attachSubmenuPosition 返回的监听器 id。
 * @returns {void}
 */
export function detachSubmenuPosition(id) {
    removeListener(id);
}
