<?php
/**
 * Server-side proxy for the pharmacy assistant.
 *
 * Reads a single OpenRouter API key from the OPENROUTER_API_KEY environment
 * variable and forwards chat requests to OpenRouter. The key never reaches the
 * browser, so one developer can set it once in Railway and every visitor can use
 * the widget with no setup.
 *
 * Includes basic per-IP rate limiting and input validation so the public
 * endpoint cannot be trivially abused.
 *
 * `GET chat-handler.php?health=1` reports whether the key reached the container,
 * without revealing it — use that first when the widget says it is unconfigured.
 *
 * `GET chat-handler.php?models=1` returns the free models OpenRouter is currently
 * offering, which is what fills the picker in the chat widget. The list is pulled
 * live and cached, because OpenRouter retires free models regularly — hard-coding
 * one is how the assistant breaks a month later.
 */

declare(strict_types=1);

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * Read a setting from the Apache request environment first (populated by the
 * PassEnv directives that docker/apache-port.sh writes) and fall back to the
 * process environment. Returns the trimmed value and where it came from, so the
 * health check can say which layer is actually delivering the key.
 *
 * @return array{0: string, 1: string} [value, source]
 */
function envSetting(string $name): array
{
    $fromServer = $_SERVER[$name] ?? null;
    if (is_string($fromServer) && trim($fromServer) !== '') {
        return [trim($fromServer), 'server'];
    }

    $fromProcess = getenv($name);
    if (is_string($fromProcess) && trim($fromProcess) !== '') {
        return [trim($fromProcess), 'env'];
    }

    return ['', 'none'];
}

[$openRouterKey, $keySource] = envSetting('OPENROUTER_API_KEY');
[$modelSetting] = envSetting('OPENROUTER_MODEL');
[$paidModelSetting] = envSetting('OPENROUTER_PAID_MODEL');
[$rateLimitSetting] = envSetting('CHAT_RATE_LIMIT');
[$rateWindowSetting] = envSetting('CHAT_RATE_WINDOW');

$maxMessageLength = 1200;
$maxMessages = 12;
$historyWindow = 10;
$rateLimit = $rateLimitSetting !== '' ? (int) $rateLimitSetting : 20;
$rateWindowSeconds = $rateWindowSetting !== '' ? (int) $rateWindowSetting : 3600;

$apiUrl = 'https://openrouter.ai/api/v1/chat/completions';
$modelsUrl = 'https://openrouter.ai/api/v1/models';
$siteTitle = 'Lomagundi & Forestal Pharmacies';

// How long the fetched free-model list stays cached on disk. Six hours keeps the
// public endpoint from turning into an OpenRouter traffic amplifier while still
// noticing roster changes the same day.
$modelCacheSeconds = 6 * 3600;

// How many free models to offer in the picker. Enough choice to route around one
// model being rate-limited, short enough to stay a usable dropdown.
$modelChoiceLimit = 3;

// The one paid model offered alongside the free ones, for when the free tier is
// rate-limited or simply answering badly. DeepSeek V4 Flash costs about $0.14 per
// million input tokens and $0.28 per million output — a few cents a month at this
// site's traffic. Set OPENROUTER_PAID_MODEL to swap it, or to an empty value to
// offer nothing but free models.
$paidModel = $paidModelSetting !== '' ? $paidModelSetting : 'deepseek/deepseek-v4-flash';
if (strtolower($paidModelSetting) === 'none') {
    $paidModel = '';
}

// Preferred families, in order. Any free model from these is floated to the top of
// the picker; everything else free still appears below them.
$preferredFamilies = ['deepseek', 'qwen', 'meta-llama', 'mistral', 'google', 'z-ai', 'moonshotai'];

// Free models that are not general-purpose chat would only confuse a pharmacy
// visitor. Some announce themselves in the id; others (coding agents especially)
// only say so in the catalogue description, so both are checked. The description
// phrases are deliberately multi-word — a bare "code" would throw out perfectly
// good general models that merely mention code among their abilities.
$excludedIdPatterns = ['guard', 'safety', 'moderation', 'embed', 'rerank', 'coder', 'whisper', 'tts'];
$excludedDescriptions = [
    'coding agent',
    'code completion',
    'coding model',
    'guardrail',
    'content moderation',
    'content safety',
    'text embedding',
];

// Used only when OpenRouter cannot be reached and no cache exists yet.
$fallbackModel = $paidModel !== '' ? $paidModel : 'deepseek/deepseek-v4-flash';

// ---------------------------------------------------------------------------
// Response helpers
// ---------------------------------------------------------------------------

function respond(bool $ok, string $message, int $status = 200, ?array $extra = null): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    $payload = ['success' => $ok, 'message' => $message];
    if ($extra !== null) {
        $payload = array_merge($payload, $extra);
    }
    // Substitute rather than throw on malformed UTF-8 from the model, so a bad byte
    // in a reply cannot turn into a blank 500 for the visitor.
    echo json_encode($payload, JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function clientIp(): string
{
    // Railway forwards the real client IP in X-Forwarded-For; fall back to REMOTE_ADDR.
    $forwarded = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
    if ($forwarded !== '') {
        $first = explode(',', $forwarded)[0];
        $first = trim($first);
        if (filter_var($first, FILTER_VALIDATE_IP) !== false) {
            return $first;
        }
    }
    return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
}

function rateLimitPath(string $ip): string
{
    $hash = hash('sha256', $ip);
    return sys_get_temp_dir() . '/chat_ratelimit_' . $hash . '.json';
}

function isRateLimited(string $ip, int $limit, int $window): bool
{
    if ($limit <= 0) {
        return false;
    }
    $path = rateLimitPath($ip);
    $now = time();
    $record = [];
    if (is_file($path)) {
        $raw = @file_get_contents($path);
        if ($raw !== false) {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                $record = $decoded;
            }
        }
    }

    $cutoff = $now - $window;
    $timestamps = [];
    foreach ($record as $ts) {
        if (is_int($ts) && $ts > $cutoff) {
            $timestamps[] = $ts;
        }
    }

    if (count($timestamps) >= $limit) {
        return true;
    }

    $timestamps[] = $now;
    @file_put_contents($path, json_encode($timestamps, JSON_THROW_ON_ERROR), LOCK_EX);
    return false;
}

// ---------------------------------------------------------------------------
// Free model discovery
// ---------------------------------------------------------------------------

/**
 * Fetch OpenRouter's catalogue and build the picker: the models that cost nothing
 * to run, newest-usable first, followed by the single paid model kept on hand for
 * when the free tier is throttled. OpenRouter adds and retires free models
 * continually, so this is derived live rather than from a hard-coded list.
 *
 * @return list<array{id: string, name: string, context: int, paid: bool}>
 */
function fetchModelOptions(
    string $url,
    string $key,
    array $preferred,
    array $excludedIds,
    array $excludedDescriptions,
    int $limit,
    string $paidModel
): array {
    $ch = curl_init($url);
    if ($ch === false) {
        return [];
    }

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key],
    ]);

    $body = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);

    if ($body === false || $error !== '' || $status < 200 || $status >= 300) {
        error_log('chat-handler: could not list OpenRouter models (HTTP ' . $status . ') ' . $error);
        return [];
    }

    $decoded = json_decode($body, true);
    if (!is_array($decoded) || !isset($decoded['data']) || !is_array($decoded['data'])) {
        error_log('chat-handler: unexpected model list payload from OpenRouter.');
        return [];
    }

    $free = [];
    $paid = null;

    foreach ($decoded['data'] as $entry) {
        if (!is_array($entry) || !isset($entry['id']) || !is_string($entry['id'])) {
            continue;
        }

        $id = $entry['id'];

        // Pick up the display name for the configured paid model on the way past, so
        // the dropdown can label it properly instead of showing a raw slug.
        if ($paidModel !== '' && $id === $paidModel) {
            $paid = [
                'id' => $id,
                'name' => isset($entry['name']) && is_string($entry['name']) ? $entry['name'] : $id,
                'context' => (int) ($entry['context_length'] ?? 0),
                'paid' => true,
            ];
        }

        // OpenRouter marks genuinely zero-cost variants with a ":free" suffix. Trusting
        // the pricing fields alone is not enough: the Auto Router and the media models
        // (Lyria and friends) also report "0" for prompt and completion while charging
        // per request or per second elsewhere.
        if (!str_ends_with($id, ':free')) {
            continue;
        }

        $pricing = $entry['pricing'] ?? [];
        if (!is_array($pricing)) {
            continue;
        }

        // Belt and braces: every priced dimension the catalogue reports must be zero.
        $charged = false;
        foreach ($pricing as $amount) {
            if (is_numeric($amount) && (float) $amount > 0.0) {
                $charged = true;
                break;
            }
        }
        if ($charged) {
            continue;
        }

        // Must be able to take text in and give text back — no image or audio models.
        $architecture = $entry['architecture'] ?? [];
        if (is_array($architecture)) {
            $inputs = $architecture['input_modalities'] ?? ['text'];
            $outputs = $architecture['output_modalities'] ?? ['text'];
            if (is_array($inputs) && !in_array('text', $inputs, true)) {
                continue;
            }
            if (is_array($outputs) && !in_array('text', $outputs, true)) {
                continue;
            }
        }

        $name = isset($entry['name']) && is_string($entry['name']) ? $entry['name'] : $id;

        $label = strtolower($id . ' ' . $name);
        foreach ($excludedIds as $needle) {
            if (str_contains($label, $needle)) {
                continue 2;
            }
        }

        $description = isset($entry['description']) && is_string($entry['description'])
            ? strtolower($entry['description'])
            : '';
        foreach ($excludedDescriptions as $phrase) {
            if (str_contains($description, $phrase)) {
                continue 2;
            }
        }

        $free[] = [
            'id' => $id,
            'name' => $name,
            'context' => (int) ($entry['context_length'] ?? 0),
            'paid' => false,
        ];
    }

    // Float the well-known families to the top; keep everything else as a backstop
    // for the day those families have nothing free on offer.
    usort($free, static function (array $a, array $b) use ($preferred): int {
        $rank = static function (string $id) use ($preferred): int {
            foreach ($preferred as $index => $family) {
                if (str_starts_with($id, $family . '/')) {
                    return $index;
                }
            }
            return count($preferred);
        };

        $byRank = $rank($a['id']) <=> $rank($b['id']);
        if ($byRank !== 0) {
            return $byRank;
        }
        return $b['context'] <=> $a['context'];
    });

    $options = array_slice($free, 0, $limit);

    // The paid model goes last, so the free options are what a visitor reaches first
    // and choosing to spend money is always a deliberate step down the list.
    if ($paid !== null) {
        $options[] = $paid;
    } elseif ($paidModel !== '') {
        // Configured but absent from the catalogue — usually a retired or mistyped id.
        error_log('chat-handler: paid model "' . $paidModel . '" is not in the OpenRouter catalogue.');
    }

    return $options;
}

/**
 * The picker list wrapped in a disk cache, so a busy page cannot turn every visitor
 * into an outbound request to OpenRouter.
 *
 * @return list<array{id: string, name: string, context: int, paid: bool}>
 */
function cachedModelOptions(
    string $url,
    string $key,
    array $preferred,
    array $excludedIds,
    array $excludedDescriptions,
    int $limit,
    string $paidModel,
    int $ttl
): array {
    // Keying the cache on the paid model keeps a changed OPENROUTER_PAID_MODEL from
    // being masked by a list built under the previous value.
    $path = sys_get_temp_dir() . '/chat_models_' . substr(hash('sha256', $paidModel), 0, 16) . '.json';

    if (is_file($path) && (time() - (int) @filemtime($path)) < $ttl) {
        $raw = @file_get_contents($path);
        if ($raw !== false) {
            $decoded = json_decode($raw, true);
            if (is_array($decoded) && $decoded !== []) {
                return $decoded;
            }
        }
    }

    $models = fetchModelOptions($url, $key, $preferred, $excludedIds, $excludedDescriptions, $limit, $paidModel);
    if ($models !== []) {
        @file_put_contents($path, json_encode($models), LOCK_EX);
        return $models;
    }

    // Upstream is unhappy — serve the stale cache rather than an empty picker.
    if (is_file($path)) {
        $raw = @file_get_contents($path);
        if ($raw !== false) {
            $decoded = json_decode($raw, true);
            if (is_array($decoded) && $decoded !== []) {
                return $decoded;
            }
        }
    }

    return [];
}

function cleanText(?string $value): string
{
    if ($value === null) {
        return '';
    }
    return trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $value) ?? '');
}

// ---------------------------------------------------------------------------
// Request handling
// ---------------------------------------------------------------------------

// Deployment check: `GET chat-handler.php?health=1` reports whether the container
// can actually see the API key, and by which route. Deliberately returns no key
// material — only a length and a prefix flag, enough to spot a truncated or
// quote-wrapped value pasted into the hosting dashboard.
if (isset($_GET['health'])) {
    respond(true, 'OK', 200, [
        'configured' => $openRouterKey !== '',
        'keySource' => $keySource,
        'keyLength' => strlen($openRouterKey),
        'keyPrefixOk' => str_starts_with($openRouterKey, 'sk-or-'),
        'pinnedModel' => $modelSetting,
        'paidModel' => $paidModel,
        'curl' => function_exists('curl_init'),
        'mbstring' => function_exists('mb_strlen'),
    ]);
}

// Powers the model picker in the widget. Cached upstream-side, so this stays cheap
// even though it is public.
if (isset($_GET['models'])) {
    if ($openRouterKey === '') {
        respond(false, 'The pharmacy assistant is not configured right now.', 503, ['models' => []]);
    }

    $available = cachedModelOptions(
        $modelsUrl,
        $openRouterKey,
        $preferredFamilies,
        $excludedIdPatterns,
        $excludedDescriptions,
        $modelChoiceLimit,
        $paidModel,
        $modelCacheSeconds
    );

    respond(true, 'OK', 200, [
        'models' => $available,
        // A pinned OPENROUTER_MODEL wins over anything the visitor picks.
        'pinned' => $modelSetting !== '' ? $modelSetting : null,
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(false, 'Only POST requests are accepted.', 405);
}

if ($openRouterKey === '') {
    respond(false, 'The pharmacy assistant is not configured right now. Please call or WhatsApp us.', 503);
}

$ip = clientIp();
if (isRateLimited($ip, $rateLimit, $rateWindowSeconds)) {
    respond(false, 'Too many messages right now. Please wait a few minutes and try again.', 429);
}

$rawInput = file_get_contents('php://input');
if ($rawInput === false || $rawInput === '') {
    respond(false, 'No message data received.', 400);
}

try {
    $input = json_decode($rawInput, true, 64, JSON_THROW_ON_ERROR);
} catch (JsonException $e) {
    respond(false, 'Invalid JSON body.', 400);
}

if (!is_array($input) || !isset($input['messages']) || !is_array($input['messages'])) {
    respond(false, 'Request must contain a "messages" array.', 400);
}

$messages = $input['messages'];
if (count($messages) < 1 || count($messages) > $maxMessages) {
    respond(false, 'Message history is out of range.', 400);
}

$validated = [];
foreach ($messages as $msg) {
    if (!is_array($msg) || !isset($msg['role'], $msg['content'])) {
        respond(false, 'Malformed message object.', 400);
    }
    if (!in_array($msg['role'], ['user', 'assistant'], true)) {
        respond(false, 'Invalid message role.', 400);
    }
    $text = cleanText((string) $msg['content']);
    if ($text === '' || mb_strlen($text) > $maxMessageLength) {
        respond(false, 'Message content is empty or too long.', 400);
    }
    $validated[] = ['role' => $msg['role'], 'content' => $text];
}

$validated = array_slice($validated, -$historyWindow);

// Optional web search — the widget sends websearch:true only when the visitor has
// turned the globe toggle on. Each search is billed to the key (a fraction of a
// cent), so it stays a deliberate act rather than a silent default.
$webSearch = isset($input['websearch']) && $input['websearch'] === true;

// ---------------------------------------------------------------------------
// Resolve the model
//
// A pinned OPENROUTER_MODEL always wins. Otherwise the visitor may choose from the
// picker — and the choice is checked against that same list rather than trusted,
// because the request is unauthenticated and the key behind it is ours to protect.
// With nothing chosen the first free model is used, so the dropdown starts free.
// ---------------------------------------------------------------------------

if ($modelSetting !== '') {
    $model = $modelSetting;
} else {
    $available = cachedModelOptions(
        $modelsUrl,
        $openRouterKey,
        $preferredFamilies,
        $excludedIdPatterns,
        $excludedDescriptions,
        $modelChoiceLimit,
        $paidModel,
        $modelCacheSeconds
    );
    $allowedIds = array_column($available, 'id');

    $requested = isset($input['model']) && is_string($input['model']) ? trim($input['model']) : '';

    if ($requested !== '' && in_array($requested, $allowedIds, true)) {
        $model = $requested;
    } elseif ($allowedIds !== []) {
        $model = $allowedIds[0];
    } else {
        // OpenRouter's catalogue is unreachable and nothing is cached. Use the paid
        // model rather than leaving the assistant dead; pin OPENROUTER_MODEL to a free
        // model if you would rather it never spend anything.
        $model = $fallbackModel;
        error_log('chat-handler: no model list available, falling back to ' . $fallbackModel);
    }
}

date_default_timezone_set('Africa/Harare');

$systemPrompt = <<<'PROMPT'
You are the website assistant for Lomagundi & Forestal Pharmacies in Zimbabwe, established 2001.

Branch facts — the only details you may state about the business:
- Lomagundi Pharmacy (flagship branch), 11 Magamba Way, Box 303, Chinhoyi. Hours: Mon–Fri 08:00–17:00, Sat 08:00–13:00. Phone and WhatsApp: +263 77 226 3595.
- Forestal Machipisa Pharmacy, STD 4097 Machipisa, Harare African Township, Harare. Hours: daily 07:30–22:00. Email: help@machipisaforestal.com.
- Departments at both branches: Prescriptions & OTC medicines, Women's Health & Upkeep, Baby & Maternity Care, Beauty & Personal Care. Optical Care and Stationery & Essentials are at the Lomagundi (Chinhoyi) branch only.

Use only these facts when talking about the pharmacies — never invent addresses, opening hours, prices or stock levels. Help with branch information, hours, services and general product questions. Never diagnose, prescribe, claim live stock or replace a pharmacist or doctor. For symptoms, interactions, dosage, pregnancy, emergencies or uncertain medicine advice, direct the user to a qualified pharmacist or medical professional. Keep answers concise and friendly.
PROMPT;

// The models have no clock of their own — without this, "what's today's date?"
// gets answered with a confident guess months out of date.
$systemPrompt = 'Today\'s date is ' . date('l, j F Y') . ' (Africa/Harare time).' . "\n\n" . $systemPrompt;

if ($webSearch) {
    $systemPrompt .= "\n\nThe visitor has enabled web search. Search results are attached to the message: use them for genuinely time-sensitive or location-specific facts (public holidays, national guidance, product news) and name the sources you used. The branch facts above are authoritative — never let search results override them. The same safety rules apply.";
}

$payload = [
    'model' => $model,
    'messages' => array_merge(
        [['role' => 'system', 'content' => $systemPrompt]],
        $validated
    ),
    'temperature' => 0.3,
    // Generous on purpose: with the reasoning trace exposed (below), a model that
    // thinks at length must still have room left for the visible answer.
    'max_tokens' => 900,
    // Low effort keeps the visible answer inside the budget while still producing
    // a short native "thinking" trace, which the widget shows behind a toggle.
    // Models without reasoning ignore the parameter entirely.
    'reasoning' => ['effort' => 'low', 'exclude' => false],
];

if ($webSearch) {
    // OpenRouter's web plugin — attaches fresh search results to the message and
    // returns url_citation annotations the widget renders as source chips.
    $payload['plugins'] = [['id' => 'web', 'max_results' => 3]];
}

/**
 * Post the chat payload to OpenRouter once and return [body, status, curlError].
 *
 * Split out so the 429 retry below can repeat the identical call unchanged.
 *
 * @return array{0: string, 1: int, 2: string}
 */
function sendToOpenRouter(string $apiUrl, string $key, string $siteTitle, array $payload): array
{
    $ch = curl_init($apiUrl);
    if ($ch === false) {
        respond(false, 'Could not initialize outbound connection.', 500);
    }

    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_THROW_ON_ERROR),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $key,
            'Content-Type: application/json',
            'HTTP-Referer: https://' . ($_SERVER['HTTP_HOST'] ?? 'lomagundi-pharmacy.com'),
            'X-OpenRouter-Title: ' . $siteTitle,
        ],
    ]);

    $body = curl_exec($ch);
    $curlError = curl_error($ch);
    $statusCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return [$body === false ? '' : $body, $statusCode, $curlError];
}

[$responseBody, $statusCode, $curlError] = sendToOpenRouter($apiUrl, $openRouterKey, $siteTitle, $payload);

// Free models sit in shared upstream pools that are throttled frequently — often
// several times an hour. Rather than bounce the visitor with a busy message, one
// retry on the paid model keeps the assistant answering; at DeepSeek V4 Flash
// prices that is roughly a hundredth of a cent per message, inside even a modest
// weekly key budget. A pinned OPENROUTER_MODEL is never swapped (pinning is how an
// operator forbids spending), a visitor who already chose the paid model is not
// retried, and OPENROUTER_PAID_MODEL=none disables the retry like everything else
// paid.
if (
    $statusCode === 429
    && $modelSetting === ''
    && $paidModel !== ''
    && $model !== $paidModel
) {
    error_log('chat-handler: model ' . $model . ' rate-limited (HTTP 429); retrying once with ' . $paidModel);
    $model = $paidModel;
    $payload['model'] = $paidModel;
    [$responseBody, $statusCode, $curlError] = sendToOpenRouter($apiUrl, $openRouterKey, $siteTitle, $payload);
}

if ($curlError !== '' || ($statusCode === 0 && $responseBody === '')) {
    error_log('chat-handler: curl failure contacting OpenRouter: ' . $curlError);
    respond(false, 'Could not reach the assistant service. Please try again shortly.', 502);
}

try {
    // A completion response nests four levels deep ({} -> choices[] -> {} -> message{}),
    // and error bodies can go deeper still, so keep the default decode depth.
    $apiResponse = json_decode($responseBody, true, 512, JSON_THROW_ON_ERROR);
} catch (JsonException $e) {
    error_log('chat-handler: could not decode OpenRouter response (HTTP ' . $statusCode . '): ' . $e->getMessage());
    respond(false, 'Unexpected response from the assistant service.', 502);
}

if ($statusCode < 200 || $statusCode >= 300) {
    $providerMessage = '';
    if (is_array($apiResponse) && isset($apiResponse['error']['message']) && is_string($apiResponse['error']['message'])) {
        $providerMessage = $apiResponse['error']['message'];
    }

    // Log the real cause for the operator; the visitor gets something readable.
    error_log(sprintf(
        'chat-handler: OpenRouter returned HTTP %d for model %s: %s',
        $statusCode,
        $model,
        $providerMessage !== '' ? $providerMessage : '(no error message)'
    ));

    if ($statusCode === 429) {
        respond(false, 'The assistant is busy right now — please try again in a minute.', 502);
    }
    if ($statusCode === 401 || $statusCode === 403) {
        respond(false, 'The pharmacy assistant is not configured correctly. Please call or WhatsApp us.', 502);
    }
    if ($statusCode === 402) {
        // The key is valid but its credit or budget is spent. Without this branch the
        // visitor would see OpenRouter's raw quota message.
        respond(false, 'The assistant is out of credit right now. Please call or WhatsApp us.', 502);
    }

    respond(false, $providerMessage !== '' ? $providerMessage : 'Assistant service returned an error.', 502);
}

if (
    !is_array($apiResponse) ||
    !isset($apiResponse['choices'][0]['message']) ||
    !is_array($apiResponse['choices'][0]['message'])
) {
    respond(false, 'The assistant returned an empty response.', 502);
}

// Content can legitimately be null when a reasoning model spends its whole
// completion budget on the trace — the rescue further down recovers from that,
// so it must not be treated as a hard failure here.
$reply = is_string($apiResponse['choices'][0]['message']['content'] ?? null)
    ? trim($apiResponse['choices'][0]['message']['content'])
    : '';

// Native reasoning trace, shown in the widget behind a "show thinking" toggle.
// Providers deliver it either as message.reasoning or as reasoning_details parts.
$assistantMessage = $apiResponse['choices'][0]['message'];
if (!is_array($assistantMessage)) {
    $assistantMessage = [];
}

$thinking = '';
if (is_string($assistantMessage['reasoning'] ?? null) && trim($assistantMessage['reasoning']) !== '') {
    $thinking = trim($assistantMessage['reasoning']);
} elseif (is_array($assistantMessage['reasoning_details'] ?? null)) {
    $parts = [];
    foreach ($assistantMessage['reasoning_details'] as $detail) {
        if (is_array($detail) && is_string($detail['text'] ?? null) && trim($detail['text']) !== '') {
            $parts[] = trim($detail['text']);
        }
    }
    $thinking = implode("\n\n", $parts);
}
if (mb_strlen($thinking) > 4000) {
    $thinking = rtrim(mb_substr($thinking, 0, 4000)) . '…';
}

// A reasoning model can spend its whole completion budget on its trace and hand
// back a null content; some providers occasionally return a blank content with no
// trace at all. Either way the visitor saw "The assistant returned an empty
// response." — so ANY empty reply is retried once with the trace excluded and a
// fresh, larger budget. The original trace is kept for the thinking toggle when
// one exists.
if ($reply === '') {
    $finishReason = $apiResponse['choices'][0]['finish_reason'] ?? 'unknown';
    error_log(sprintf(
        'chat-handler: empty content (finish_reason %s, %d chars of reasoning) for model %s; retrying with reasoning excluded',
        is_string($finishReason) ? $finishReason : 'unknown',
        mb_strlen($thinking),
        $model
    ));
    $payload['max_tokens'] = 1200;
    $payload['reasoning'] = ['effort' => 'low', 'exclude' => true];
    [$responseBody, $statusCode, $curlError] = sendToOpenRouter($apiUrl, $openRouterKey, $siteTitle, $payload);

    if ($curlError === '' && $statusCode >= 200 && $statusCode < 300) {
        $retryResponse = json_decode($responseBody, true, 512);
        $retryMessage = $retryResponse['choices'][0]['message'] ?? null;
        if (is_array($retryMessage) && is_string($retryMessage['content'] ?? null)) {
            $reply = trim($retryMessage['content']);
        }
    }
}

if ($reply === '') {
    error_log('chat-handler: still empty after reasoning-excluded retry for model ' . $model);
    respond(false, 'The assistant could not answer just now — please try again in a moment.', 502);
}

// Web-search citations, rendered as chips under the reply. Only http(s) URLs are
// accepted; titles and snippets are reduced to plain text on the way out so the
// widget can render them safely.
$sources = [];
$annotations = $assistantMessage['annotations'] ?? null;
if (is_array($annotations)) {
    foreach ($annotations as $annotation) {
        if (count($sources) >= 6) {
            break;
        }
        if (!is_array($annotation) || ($annotation['type'] ?? '') !== 'url_citation') {
            continue;
        }
        $citation = $annotation['url_citation'] ?? null;
        if (!is_array($citation)) {
            continue;
        }
        $url = is_string($citation['url'] ?? null) ? filter_var($citation['url'], FILTER_VALIDATE_URL) : false;
        if ($url === false || !preg_match('~^https?://~i', $url)) {
            continue;
        }
        $title = cleanText(is_string($citation['title'] ?? null) ? $citation['title'] : '');
        if ($title === '') {
            $title = (string) (parse_url($url, PHP_URL_HOST) ?? $url);
        }
        $snippet = mb_substr(cleanText(is_string($citation['content'] ?? null) ? $citation['content'] : ''), 0, 200);
        $sources[] = ['url' => $url, 'title' => $title, 'snippet' => $snippet];
    }
}

respond(true, 'OK', 200, [
    'reply' => $reply,
    'model' => $model,
    'thinking' => $thinking,
    'sources' => $sources,
    'searched' => $webSearch,
]);
