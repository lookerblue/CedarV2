namespace CedarLayout.Components.Layout;

/// <summary>
/// 主菜单节点模型，用于描述一级菜单及其下挂的二级菜单。
/// 该类型为不可变数据载体，仅在应用启动时由 <see cref="CdMenuProvider"/> 构造一次，
/// 渲染阶段只读访问，因此不实现通知机制。
/// </summary>
public sealed class CdMenuItem
{
    /// <summary>
    /// 菜单显示标题。一级菜单在侧栏收缩态下不显示该文字，仅作为图标提示（title）使用。
    /// </summary>
    public required string Title { get; init; }

    /// <summary>
    /// Bootstrap Icons 类名，需包含前缀（例如 "bi bi-house-door"）。
    /// 为 <c>null</c> 时该菜单项不渲染图标。
    /// </summary>
    public string? Icon { get; init; }

    /// <summary>
    /// 导航地址。含子菜单的一级节点该值为 <c>null</c>，因为此类节点只负责展开子菜单而不触发导航。
    /// </summary>
    public string? Href { get; init; }

    /// <summary>
    /// 二级菜单集合。无子菜单时返回空集合而非 <c>null</c>，
    /// 使渲染代码无需做空值判断。
    /// </summary>
    public IReadOnlyList<CdMenuItem> Children { get; init; } = [];

    /// <summary>
    /// 是否包含二级菜单。含子菜单的一级项渲染为按钮（仅展开/激活），否则渲染为导航链接。
    /// </summary>
    public bool HasChildren => Children.Count > 0;

    /// <summary>
    /// 导航链接是否要求精确匹配当前路由。
    /// 仅首页这类根路径需要精确匹配，否则任何路由都会把它同时高亮。
    /// </summary>
    public bool ExactMatch { get; init; }

    /// <summary>
    /// 创建含子菜单的一级节点。
    /// </summary>
    /// <param name="title">菜单显示标题，不能为空。</param>
    /// <param name="icon">Bootstrap Icons 类名，可为 <c>null</c>。</param>
    /// <param name="children">二级菜单节点集合。</param>
    /// <returns>不含导航地址的一级菜单节点。</returns>
    public static CdMenuItem Group(string title, string? icon, params CdMenuItem[] children)
        => new()
        {
            Title = title,
            Icon = icon,
            // 含子菜单的节点不参与导航，这里显式保持为 null，避免渲染层误用
            Href = null,
            Children = children,
        };

    /// <summary>
    /// 创建不含子菜单的叶子节点（可作一级项，也可作二级项）。
    /// </summary>
    /// <param name="title">菜单显示标题，不能为空。</param>
    /// <param name="href">导航地址，不能为空。</param>
    /// <param name="icon">Bootstrap Icons 类名，可为 <c>null</c>。</param>
    /// <param name="exactMatch">是否要求路由精确匹配，默认 <c>false</c>（前缀匹配）。</param>
    /// <returns>不含子菜单的菜单节点。</returns>
    public static CdMenuItem Leaf(string title, string href, string? icon = null, bool exactMatch = false)
        => new()
        {
            Title = title,
            Icon = icon,
            Href = href,
            ExactMatch = exactMatch,
        };
}
