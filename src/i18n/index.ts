import * as Messages from "./all";

type I18n_Data = typeof Messages.en;
export type I18n_Key = keyof I18n_Data;
export type Locale = keyof typeof Messages;

const DEFAULT_LOCALE: Locale = "en";

export default class I18n {
	private locale: Locale = DEFAULT_LOCALE;
	private messages: I18n_Data = {} as I18n_Data;

	constructor(locale?: Locale | string) {
		if (locale !== undefined) {
			this.updateLocale(locale as Locale);
		} else {
			this.updateLocale(DEFAULT_LOCALE);
		}
	}

	public format(key: I18n_Key, ...args: unknown[]): string {
		if (!(key in this.messages)) {
			return `Missing localization for ${key} in ${this.locale}`;
		}
		if (args.length > 0)
			return this.messages[key].replace(/{\$([0-9]+)\$}/g, (_, p1) => {
				return String(args[p1]);
			});
		return this.messages[key];
	}

	public updateLocale(newLocale: Locale) {
		newLocale = newLocale.toLowerCase() as Locale;
		if (this.locale != newLocale) {
			if (!(newLocale in Messages)) {
				const localeShort: Locale = newLocale.substring(0, 2) as Locale;
				if (!(localeShort in Messages)) {
					// console.log(
					// 	`Missing locale ${newLocale}, falling back to default, ${DEFAULT_LOCALE}`,
					// );
					this.locale = DEFAULT_LOCALE;
				} else {
					// console.log(
					// 	`Missing locale ${newLocale}, falling back to ${localeShort}`,
					// );
					this.locale = localeShort;
				}
			} else {
				this.locale = newLocale;
			}
			this.messages = {
				...Messages[DEFAULT_LOCALE],
				...Messages[this.locale],
			};
		}
	}
}
