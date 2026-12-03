type SafetyClassification =
    typeof SafetyClassification[keyof typeof SafetyClassification];

const SafetyClassification = {
    Blocked: "blocked",
    Review: "review",
    Safe: "safe",
} as const;

export { SafetyClassification };
