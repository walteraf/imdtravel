export const AVAILABLE_FLIGHTS = [
    { flight: "AA123", day: "2025-11-15", value: 500.00 },
    { flight: "AA123", day: "2025-11-20", value: 550.00 },
    { flight: "BA456", day: "2025-11-15", value: 750.00 },
    { flight: "BA456", day: "2025-12-01", value: 800.00 },
    { flight: "LA789", day: "2025-11-25", value: 450.00 },
    { flight: "LA789", day: "2025-12-10", value: 480.00 },
    { flight: "UA999", day: "2025-11-30", value: 920.00 },
    { flight: "DL555", day: "2025-12-05", value: 680.00 },
];

export function generateUsers(count) {
    const users = [];
    for (let i = 1; i <= count; i++) {
        users.push(`user_${i}`);
    }
    return users;
}

export function getRandomElement(array) {
    return array[Math.floor(Math.random() * array.length)];
}

export function generateBuyTicketPayload(ft, userPool) {
    const flightData = getRandomElement(AVAILABLE_FLIGHTS);
    const user = getRandomElement(userPool);

    return {
        flight: flightData.flight,
        day: flightData.day,
        user: user,
        ft: ft
    };
}

export function calculateAvailability(successCount, totalCount) {
    if (totalCount === 0) return 0;
    return (successCount / totalCount) * 100;
}

export function formatDuration(ms) {
    if (ms < 1000) return `${ms.toFixed(0)}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
    return `${(ms / 60000).toFixed(2)}min`;
}