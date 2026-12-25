export interface SelectionInfo {
    text: string;
    rect: DOMRect;
}

//获取有效的划词信息
export  function getValidSelection(): SelectionInfo | null {
    const selection = window.getSelection();
    if(!selection || selection.rangeCount === 0) return null;

    const text = selection.toString().trim();

    //1.基础过滤
    if(text.length < 2 || text.length > 500) return null;
    if(text.includes('\n') || text.includes('\r')) return  null;

    //2.忽略输入框或者编辑区域内的划词
    const range = selection.getRangeAt(0)
    const container = range.commonAncestorContainer;
    const element = container.nodeType === Node.ELEMENT_NODE
    ?(container as Element)
    : container.parentElement

    if(element) {
        const tagName = element.tagName.toLowerCase();
        if(tagName === 'input' || tagName === 'textarea' || element.isContentEditable) {
            return  null;
        }
     }

    //计算选取位置
    //将范围收缩到末尾，获取最后一个字符的位置，用于放置气泡
    const rect = range.getBoundingClientRect();

    //如果选区在不可见区域，也忽略
    if(rect.width === 0 && rect.height === 0) return null;

    return {
        text,
        rect
    };
}