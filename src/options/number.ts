import { number } from "@inquirer/prompts";
import Option from "./option";
import { type Job } from "../job";

export default class NumberOption<U = number> extends Option<number, U> {
	private defaultValue;
	private minValue;
	private maxValue;

	constructor(
		options: ConstructorParameters<typeof Option<number, U>>[0] & {
			defaultValue?: number;
			minValue?: number;
			maxValue?: number;
		},
	) {
		super(options);
		this.defaultValue = options.defaultValue;
		this.minValue = options.minValue;
		this.maxValue = options.maxValue;
	}

	public async prompt(job: Job): Promise<U | undefined> {
		if (!this.shouldDisplay(job)) {
			return undefined;
		}
		this.value = super.transform(
			await number({
				message: `${this.name}${this.description ? `\n${this.description}` : ""}`,
				min: this.minValue,
				max: this.maxValue,
				default: this.defaultValue,
				required: this.required,
			}),
		) as undefined;
		return this.value;
	}
}
