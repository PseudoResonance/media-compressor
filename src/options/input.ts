import { input } from "@inquirer/prompts";
import Option from "./option";
import { type Job } from "../job";

export default class InputOption<U = string> extends Option<string, U> {
	private defaultValue;
	private validator;

	constructor(
		options: ConstructorParameters<typeof Option<string, U>>[0] & {
			defaultValue?: string;
			validator?: (value: string) => boolean;
		},
	) {
		super(options);
		this.defaultValue = options.defaultValue;
		this.validator = options.validator;
	}

	public async prompt(job: Job): Promise<U | undefined> {
		if (!this.shouldDisplay(job)) {
			return undefined;
		}
		this.value = super.transform(
			await input({
				message: `${this.name}${this.description ? `\n${this.description}` : ""}`,
				default: this.defaultValue,
				validate: this.validator,
				required: this.required,
			}),
		) as undefined;
		return this.value;
	}
}
