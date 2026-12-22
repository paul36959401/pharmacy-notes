/* Lets the notes site (題目暫存區, 購物紀錄) know that this computer has the 小幫手 (and which version). */
document.documentElement.dataset.ndShopHelper = chrome.runtime.getManifest().version;
