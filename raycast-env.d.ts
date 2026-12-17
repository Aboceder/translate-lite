/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** 优先接口 - 三个接口始终同时翻译。选了具体接口就等它的结果排在最上面，其他接口的结果作为备选列在下方。 */
  "engine": "auto" | "google" | "bing" | "youdao"
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `translate` command */
  export type Translate = ExtensionPreferences & {}
  /** Preferences accessible in the `ocr` command */
  export type Ocr = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `translate` command */
  export type Translate = {
  /** 要翻译的文字 */
  "queryText": string
}
  /** Arguments passed to the `ocr` command */
  export type Ocr = {}
}

