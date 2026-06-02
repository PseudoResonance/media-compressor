import { type Job } from "../job";

export default abstract class Option<T, U = T> {
	protected name;
	protected description;
	protected required;
	protected value: T | undefined;
	protected shouldDisplay_;
	protected transform_;

	constructor(options: {
		name: string;
		description?: string;
		required?: boolean;
		shouldDisplay?: (job: Job) => boolean;
		transform?: (value: T | undefined) => U;
	}) {
		this.name = options.name;
		this.description = options.description;
		this.required = options.required ? true : false;
		this.shouldDisplay_ = options.shouldDisplay;
		this.transform_ = options.transform;
	}

	public abstract prompt(job: Job): Promise<U | undefined>;

	protected shouldDisplay(job: Job): boolean {
		if (typeof this.shouldDisplay_ === "function") {
			return this.shouldDisplay_(job);
		}
		return true;
	}

	protected transform(value: T | undefined): U | undefined {
		if (typeof this.transform_ === "function") {
			return this.transform_(value);
		}
		return value as unknown as U;
	}

	public getValue(): U | undefined {
		return this.value as unknown as U;
	}
}
