import { select } from "@inquirer/prompts";
import Option from "./option";
import { type Job } from "../job";

export default class SelectOption<
	V extends readonly {
		value: string;
		text: string;
		description?: string;
	}[],
	U = string,
> extends Option<string, U> {
	private defaultValue;
	private options;

	constructor(
		options: ConstructorParameters<typeof Option<string, U>>[0] & {
			defaultValue: V[number]["value"];
			options: V;
		},
	) {
		super(options);
		this.defaultValue = options.defaultValue;
		this.options = options.options;
	}

	public async prompt(job: Job): Promise<U | undefined> {
		if (!this.shouldDisplay(job)) {
			return undefined;
		}
		this.value = super.transform(
			await select({
				message: `${this.name}${this.description ? `\n${this.description}` : ""}`,
				default: this.defaultValue as never,
				loop: false,

				choices: this.options.map((data) => {
					return {
						value: data.value,
						name: `${data.text}${data.description ? `\t\t${data.description}` : ""}`,
						// description: data.description,
					};
				}),
			}),
		) as undefined;
		return this.value;
	}
}
