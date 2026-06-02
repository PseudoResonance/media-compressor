import { confirm } from "@inquirer/prompts";
import Option from "./option";
import { type Job } from "../job";

export default class BooleanOption<U = boolean> extends Option<boolean, U> {
	private defaultValue;

	constructor(
		options: ConstructorParameters<typeof Option<boolean, U>>[0] & {
			defaultValue: boolean;
		},
	) {
		super(options);
		this.defaultValue = options.defaultValue;
	}

	public async prompt(job: Job): Promise<U | undefined> {
		if (!this.shouldDisplay(job)) {
			return undefined;
		}
		this.value = super.transform(
			await confirm({
				message: `${this.name}${this.description ? `\n${this.description}` : ""}`,
				default: this.defaultValue,
			}),
		) as undefined;
		return this.value;
	}
}
