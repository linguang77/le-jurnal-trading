//+------------------------------------------------------------------+
//|                                        LE_JURNAL_MT4_SYNC.mq4      |
//|                     LE JURNAL TRADING - MetaTrader 4 integration   |
//|                                                                  |
//|  Pushes an account snapshot, closed history orders and currently  |
//|  open orders to the LE JURNAL TRADING Integration API over HTTPS. |
//|  State is persisted so restarts never re-send the same record.    |
//+------------------------------------------------------------------+
#property copyright "LE JURNAL TRADING"
#property link      "https://example.invalid/le-jurnal-trading"
#property version   "1.0.0"
#property strict
#property description "Sync MT4 balance, closed trades and open orders to LE JURNAL TRADING via WebRequest."

//--------------------------------------------------------------------
// INPUTS
//--------------------------------------------------------------------
input string InpApiBaseUrl      = "https://api.example.com"; // API base URL (https://host, NO trailing path)
input string InpApiKey          = "";                        // User API key (SECRET - never written to logs)
input string InpAccountLabel    = "MT4 Account";             // Friendly label shown in the journal
input int    InpSyncIntervalSec = 60;                        // Sync interval in seconds (OnTimer)
input int    InpHistoryDays     = 30;                        // How many days of closed history to scan
input bool   InpAutoSync        = true;                      // Enable automatic syncing
input int    InpMaxBatchSize    = 25;                        // Maximum trades per HTTP request
input int    InpRetryAttempts   = 3;                         // Retry attempts for transient errors
input int    InpTimeoutMs       = 10000;                     // WebRequest timeout in milliseconds
input int    InpLogLevel        = 2;                         // 0=none 1=error 2=info 3=debug
input bool   InpDryRun          = true;                      // true = write payload to file, send nothing

//--------------------------------------------------------------------
// CONSTANTS
//--------------------------------------------------------------------
#define STATE_FILE   "LE_JOURNAL_MT4_state.csv"
#define DRYRUN_FILE  "LE_JOURNAL_MT4_payload.jsonl"
#define ENDPOINT     "/api/integrations/mt/sync"
#define PLATFORM     "MT4"
#define MAX_BODY_LOG 600

//--------------------------------------------------------------------
// GLOBAL STATE
//--------------------------------------------------------------------
string g_stateId[];      // external ids already acknowledged by the API
string g_stateKey[];     // idempotency keys associated with those ids
string g_recJson[];      // serialized trade objects collected in the current scan
string g_recExt[];       // their external ids
string g_recKey[];       // their idempotency keys

datetime g_lastAttempt = 0;
int      g_lastResult  = 0;   // last HTTP code (or -1)
int      g_lastSent    = 0;
int      g_lastSkipped = 0;
string   g_lastMessage = "initialized";

//--------------------------------------------------------------------
// LOGGING (the API key is NEVER passed to any of these functions)
//--------------------------------------------------------------------
void Log(int level, string message)
{
   if (InpLogLevel < level)
      return;
   string prefix = "LE_JOURNAL_MT4";
   if (level == 1) prefix += " ERROR";
   else if (level == 2) prefix += " INFO";
   else prefix += " DEBUG";
   Print(prefix, ": ", message);
}

void UpdateComment()
{
   string text = "LE JURNAL TRADING - MT4 Sync\n";
   text += "Status      : " + g_lastMessage + "\n";
   text += "Last HTTP   : " + IntegerToString(g_lastResult) + "\n";
   text += "Sent/Skipped: " + IntegerToString(g_lastSent) + "/" + IntegerToString(g_lastSkipped) + "\n";
   text += "Last attempt: " + TimeToString(g_lastAttempt, TIME_DATE | TIME_MINUTES) + "\n";
   text += "Mode        : " + (InpDryRun ? "DRY RUN (no network)" : "LIVE") + "\n";
   text += "Auto sync   : " + (InpAutoSync ? "ON" : "OFF");
   Comment(text);
}

//--------------------------------------------------------------------
// STRING / JSON HELPERS - MQL4 has no native JSON serializer
//--------------------------------------------------------------------
string HexDigit(int v)
{
   string digits = "0123456789abcdef";
   return StringSubstr(digits, (v & 0xF), 1);
}

string Hex4(ushort v)
{
   int x = (int)v;
   string s = "";
   for (int i = 3; i >= 0; i--)
      s += HexDigit((x >> (i * 4)) & 0xF);
   return s;
}

string Hex8(uint v)
{
   string s = "";
   for (int i = 7; i >= 0; i--)
      s += HexDigit((int)((v >> (i * 4)) & 0xF));
   return s;
}

// Escapes a UTF-16 string into a valid JSON string body (no surrounding quotes).
// Control characters use short escapes; every non-ASCII code unit is emitted as
// \uXXXX. Surrogate pairs are emitted as two escapes, which JSON parsers recombine.
string JsonEscape(const string value)
{
   int len = StringLen(value);
   string out = "";
   for (int i = 0; i < len; i++)
   {
      ushort c = StringGetCharacter(value, i);
      switch ((int)c)
      {
         case 34: out += "\\\""; break;   // double quote
         case 92: out += "\\\\"; break;   // backslash
         case 8:  out += "\\b";  break;
         case 9:  out += "\\t";  break;
         case 10: out += "\\n";  break;
         case 12: out += "\\f";  break;
         case 13: out += "\\r";  break;
         default:
            // StringConcatenate/StringAdd avoid repeated reallocation of the
            // growing escape buffer; CharToString converts the code unit safely.
            if (c < 0x20 || c > 0x7E)
               out = StringConcatenate(out, "\\u", Hex4(c));
            else
               out = StringAdd(out, CharToString((uchar)c));
            break;
      }
   }
   return out;
}

string J(const string value)         { return "\"" + JsonEscape(value) + "\""; }
string D(const double value, int dp) { return DoubleToStr(value, dp); }
string I(const int value)            { return IntegerToString(value); }

// FNV-1a and djb2 combined into a stable 64-bit-looking hex fingerprint.
// Two independent hashes make accidental collisions practically impossible.
uint HashFnv1a(const string s)
{
   uint h = (uint)2166136261;
   int len = StringLen(s);
   for (int i = 0; i < len; i++)
   {
      h ^= (uint)StringGetCharacter(s, i);
      h *= (uint)16777619;
   }
   return h;
}

uint HashDjb2(const string s)
{
   uint h = 5381;
   int len = StringLen(s);
   for (int i = 0; i < len; i++)
      h = h * 33 + (uint)StringGetCharacter(s, i);
   return h;
}

string StableHash(const string s)
{
   return Hex8(HashFnv1a(s)) + Hex8(HashDjb2(s));
}

//--------------------------------------------------------------------
// PERSISTENT STATE (MQL4/Files/LE_JOURNAL_MT4_state.csv)
// FileOpen with a relative name resolves inside <terminal>/MQL4/Files.
//--------------------------------------------------------------------
int FindState(const string externalId)
{
   for (int i = 0; i < ArraySize(g_stateId); i++)
      if (g_stateId[i] == externalId)
         return i;
   return -1;
}

void LoadState()
{
   ArrayResize(g_stateId, 0);
   ArrayResize(g_stateKey, 0);
   int handle = FileOpen(STATE_FILE, FILE_READ | FILE_TXT | FILE_SHARE_READ, ',');
   if (handle == INVALID_HANDLE)
   {
      Log(2, "No state file found (first run) - all records will be treated as new.");
      return;
   }
   while (!FileIsEnding(handle))
   {
      string line = FileReadString(handle);
      int p1 = StringFind(line, ",");
      if (p1 <= 0) continue;
      string ext = StringSubstr(line, 0, p1);
      string key = StringSubstr(line, p1 + 1);
      int p2 = StringFind(key, ",");            // third column is a timestamp
      if (p2 > 0) key = StringSubstr(key, 0, p2);
      int n = ArraySize(g_stateId);
      ArrayResize(g_stateId, n + 1);
      ArrayResize(g_stateKey, n + 1);
      g_stateId[n] = ext;
      g_stateKey[n] = key;
   }
   FileClose(handle);
   Log(2, "Loaded " + I(ArraySize(g_stateId)) + " known record(s) from state file.");
}

void SaveState()
{
   int handle = FileOpen(STATE_FILE, FILE_WRITE | FILE_TXT | FILE_SHARE_READ, ',');
   if (handle == INVALID_HANDLE)
   {
      Log(1, "Cannot open state file for writing. Error=" + I(GetLastError()));
      return;
   }
   for (int i = 0; i < ArraySize(g_stateId); i++)
      FileWrite(handle, g_stateId[i] + "," + g_stateKey[i] + "," + I((int)TimeCurrent()));
   FileClose(handle);
}

void UpsertState(const string externalId, const string key)
{
   int idx = FindState(externalId);
   if (idx < 0)
   {
      int n = ArraySize(g_stateId);
      ArrayResize(g_stateId, n + 1);
      ArrayResize(g_stateKey, n + 1);
      g_stateId[n] = externalId;
      g_stateKey[n] = key;
   }
   else
      g_stateKey[idx] = key;
   SaveState();
}

//--------------------------------------------------------------------
// RECORD COLLECTION
//--------------------------------------------------------------------
void AddRecord(const string json, const string externalId, const string key)
{
   int n = ArraySize(g_recJson);
   ArrayResize(g_recJson, n + 1);
   ArrayResize(g_recExt, n + 1);
   ArrayResize(g_recKey, n + 1);
   g_recJson[n] = json;
   g_recExt[n]  = externalId;
   g_recKey[n]  = key;
}

string OrderTypeText(int type)
{
   switch (type)
   {
      case OP_BUY:       return "buy";
      case OP_SELL:      return "sell";
      case OP_BUYLIMIT:  return "buy_limit";
      case OP_SELLLIMIT: return "sell_limit";
      case OP_BUYSTOP:   return "buy_stop";
      case OP_SELLSTOP:  return "sell_stop";
      default:           return "unknown";
   }
}

string AccountJson()
{
   // AccountServer()/AccountCompany() are unavailable in some legacy builds and
   // in the Strategy Tester, hence the IsTesting() guard around those reads.
   string server  = "unknown";
   string company = "unknown";
   if (!IsTesting())
   {
      server  = AccountServer();
      company = AccountCompany();
   }
   string s = "{";
   s += "\"platform\":"    + J(PLATFORM) + ",";
   s += "\"label\":"       + J(InpAccountLabel) + ",";
   s += "\"number\":"      + I(AccountNumber()) + ",";
   s += "\"balance\":"     + D(AccountBalance(), 2) + ",";
   s += "\"equity\":"      + D(AccountEquity(), 2) + ",";
   s += "\"currency\":"    + J(AccountCurrency()) + ",";
   s += "\"server\":"      + J(server) + ",";
   s += "\"broker\":"      + J(company) + ",";
   s += "\"leverage\":"    + I(AccountLeverage());
   s += "}";
   return s;
}

// Closed history order. The idempotency key includes close time and money values
// so a late broker correction (swap/commission) produces a new, updatable record.
void AddClosedOrder()
{
   int ticket = OrderTicket();
   string ext = PLATFORM + "_" + I(AccountNumber()) + "_" + I(ticket);
   string lastModified = I((int)OrderCloseTime()) + "|" + D(OrderProfit(), 2) + "|" +
                         D(OrderSwap(), 2) + "|" + D(OrderCommission(), 2);
   string key = StableHash(ext + "|" + lastModified);

   string s = "{";
   s += "\"external_id\":"  + J(ext) + ",";
   s += "\"record_type\":"  + J("trade") + ",";
   s += "\"status\":"       + J("closed") + ",";
   s += "\"ticket\":"       + I(ticket) + ",";
   s += "\"symbol\":"       + J(OrderSymbol()) + ",";
   s += "\"type\":"         + J(OrderTypeText(OrderType())) + ",";
   s += "\"lots\":"         + D(OrderLots(), 2) + ",";
   s += "\"open_time\":"    + I((int)OrderOpenTime()) + ",";
   s += "\"close_time\":"   + I((int)OrderCloseTime()) + ",";
   s += "\"open_price\":"   + D(OrderOpenPrice(), Digits) + ",";
   s += "\"close_price\":"  + D(OrderClosePrice(), Digits) + ",";
   s += "\"stop_loss\":"    + D(OrderStopLoss(), Digits) + ",";
   s += "\"take_profit\":"  + D(OrderTakeProfit(), Digits) + ",";
   s += "\"swap\":"         + D(OrderSwap(), 2) + ",";
   s += "\"commission\":"   + D(OrderCommission(), 2) + ",";
   s += "\"profit\":"       + D(OrderProfit(), 2) + ",";
   s += "\"magic\":"        + I(OrderMagicNumber()) + ",";
   s += "\"comment\":"      + J(OrderComment());
   s += "}";
   AddRecord(s, ext, key);
}

// Open order. The idempotency key uses only stable order properties (NOT live
// market price / floating P&L), otherwise every tick would create a new version.
void AddOpenOrder()
{
   int ticket = OrderTicket();
   string ext = PLATFORM + "_" + I(AccountNumber()) + "_" + I(ticket);
   string lastModified = I((int)OrderOpenTime()) + "|" + D(OrderLots(), 2) + "|" +
                         D(OrderOpenPrice(), Digits) + "|" + D(OrderStopLoss(), Digits) + "|" +
                         D(OrderTakeProfit(), Digits) + "|" + I(OrderMagicNumber());
   string key = StableHash(ext + "|open|" + lastModified);

   string s = "{";
   s += "\"external_id\":"  + J(ext) + ",";
   s += "\"record_type\":"  + J("trade") + ",";
   s += "\"status\":"       + J("open") + ",";
   s += "\"ticket\":"       + I(ticket) + ",";
   s += "\"symbol\":"       + J(OrderSymbol()) + ",";
   s += "\"type\":"         + J(OrderTypeText(OrderType())) + ",";
   s += "\"lots\":"         + D(OrderLots(), 2) + ",";
   s += "\"open_time\":"    + I((int)OrderOpenTime()) + ",";
   s += "\"close_time\":"   + "0" + ",";
   s += "\"open_price\":"   + D(OrderOpenPrice(), Digits) + ",";
   s += "\"close_price\":"  + D(OrderClosePrice(), Digits) + ",";
   s += "\"current_price\":" + D(OrderClosePrice(), Digits) + ",";
   s += "\"stop_loss\":"    + D(OrderStopLoss(), Digits) + ",";
   s += "\"take_profit\":"  + D(OrderTakeProfit(), Digits) + ",";
   s += "\"swap\":"         + D(OrderSwap(), 2) + ",";
   s += "\"commission\":"   + D(OrderCommission(), 2) + ",";
   s += "\"profit\":"       + D(OrderProfit(), 2) + ",";
   s += "\"magic\":"        + I(OrderMagicNumber()) + ",";
   s += "\"comment\":"      + J(OrderComment());
   s += "}";
   AddRecord(s, ext, key);
}

void CollectTrades()
{
   ArrayResize(g_recJson, 0);
   ArrayResize(g_recExt, 0);
   ArrayResize(g_recKey, 0);

   datetime since = TimeCurrent() - InpHistoryDays * 86400;

   int history = OrdersHistoryTotal();
   for (int i = 0; i < history; i++)
   {
      if (!OrderSelect(i, SELECT_BY_POS, MODE_HISTORY)) continue;
      if (OrderCloseTime() <= 0) continue;              // not actually closed
      if (OrderCloseTime() < since) continue;           // outside lookback window
      AddClosedOrder();
   }

   int open = OrdersTotal();
   for (int j = 0; j < open; j++)
   {
      if (!OrderSelect(j, SELECT_BY_POS, MODE_TRADES)) continue;
      AddOpenOrder();
   }
}

//--------------------------------------------------------------------
// HEARTBEAT - an account snapshot is sent on interval even without trades.
// The id is bucketed per hour so the API can de-duplicate repeated snapshots.
//--------------------------------------------------------------------
string HeartbeatId()
{
   return PLATFORM + "_" + I(AccountNumber()) + "_HB_" + TimeToString(TimeCurrent(), TIME_DATE | TIME_HOURS);
}

string HeartbeatJson(const string id)
{
   string s = "{";
   s += "\"external_id\":" + J(id) + ",";
   s += "\"record_type\":" + J("heartbeat") + ",";
   s += "\"time\":"        + I((int)TimeCurrent());
   s += "}";
   return s;
}

bool HeartbeatDue()
{
   return FindState(HeartbeatId()) < 0;
}

//--------------------------------------------------------------------
// HTTP TRANSPORT
//--------------------------------------------------------------------
string NormalizeBaseUrl(string url)
{
   while (StringLen(url) > 0 && StringSubstr(url, StringLen(url) - 1, 1) == "/")
      url = StringSubstr(url, 0, StringLen(url) - 1);
   return url;
}

int ParseHttpCode(string &headers[])
{
   int n = ArraySize(headers);
   if (n == 0) return -1;
   int sp = StringFind(headers[0], " ");
   if (sp < 0) return -1;
   string code = StringSubstr(headers[0], sp + 1, 3);
   if (StringLen(code) < 3) return -1;
   return (int)StrToLong(code);
}

string ResponseBody(uchar &result[])
{
   string s = "";
   for (int i = 0; i < ArraySize(result); i++)
      if (result[i] != 0)
         s += CharToString((uchar)result[i]);
   return s;
}

bool IsRetryable(int code)
{
   return (code == -1 || code == 0 || code == 408 || code == 429 || code >= 500);
}

// Returns the final HTTP code, or -1 on network failure after all retries.
// 200/201 = accepted, 409 = already applied (both are success for our purposes).
int PostPayload(const string payload, const string idempotencyKey)
{
   string url = NormalizeBaseUrl(InpApiBaseUrl) + ENDPOINT;

   string headers[6];
   headers[0] = "Content-Type: application/json";
   headers[1] = "Accept: application/json";
   headers[2] = "X-Api-Key: " + InpApiKey;
   headers[3] = "X-Idempotency-Key: " + idempotencyKey;
   headers[4] = "X-Platform: " + PLATFORM;
   headers[5] = "X-Account-Id: " + I(AccountNumber());
   // NOTE: headers[2] contains the secret. It is sent over the network only and
   // is never included in Print(), Comment() or the dry-run output file.

   uchar postData[];
   StringToCharArray(payload, postData, 0, StringLen(payload), CP_UTF8);

   int attempt = 0;
   int code = -1;
   while (attempt <= InpRetryAttempts)
   {
      uchar result[];
      string respHeaders[];
      ResetLastError();
      ArrayResize(result, 0);
      ArrayResize(respHeaders, 0);

      code = WebRequest("POST", url, "", headers, InpTimeoutMs, postData, result, respHeaders);
      int err = GetLastError();

      if (code == 200 || code == 201 || code == 409)
      {
         string body = ResponseBody(result);
         if (StringLen(body) > MAX_BODY_LOG)
            body = StringSubstr(body, 0, MAX_BODY_LOG) + "...";
         Log(3, "HTTP " + I(code) + " response: " + body);
         return code;
      }

      if (code == -1)
         Log(1, "WebRequest failed (err=" + I(err) + "). Check Tools > Options > Expert Advisors > WebRequest.");
      else
         Log(1, "HTTP " + I(code) + " returned for batch.");

      if (!IsRetryable(code))
      {
         Log(1, "Non-retryable status " + I(code) + " - check API key, URL and payload schema.");
         return code;
      }

      attempt++;
      if (attempt <= InpRetryAttempts)
      {
         int backoff = 250 * (1 << (attempt - 1));   // 250, 500, 1000, ... ms
         if (backoff > 4000) backoff = 4000;
         Log(2, "Retrying in " + I(backoff) + " ms (attempt " + I(attempt) + "/" + I(InpRetryAttempts) + ")");
         Sleep(backoff);
      }
   }
   return -1;
}

void WriteDryRun(const string payload, const string idempotencyKey)
{
   int handle = FileOpen(DRYRUN_FILE, FILE_WRITE | FILE_READ | FILE_TXT | FILE_SHARE_READ, ',');
   if (handle == INVALID_HANDLE)
      handle = FileOpen(DRYRUN_FILE, FILE_WRITE | FILE_TXT | FILE_SHARE_READ, ',');
   if (handle == INVALID_HANDLE)
   {
      Log(1, "Dry-run: cannot open " + DRYRUN_FILE + " (err=" + I(GetLastError()) + ")");
      return;
   }
   FileSeek(handle, 0, SEEK_END);
   // Never persist the API key, even locally in the dry-run artifact.
   FileWrite(handle, "{\"idempotency_key\":" + J(idempotencyKey) +
                     ",\"api_key\":\"<redacted>\",\"payload\":" + payload + "}");
   FileClose(handle);
}

//--------------------------------------------------------------------
// BATCH SEND
//--------------------------------------------------------------------
void SendBatch(string &items[], int from, int to, bool withHeartbeat)
{
   int count = to - from;
   if (count <= 0 && !withHeartbeat) return;

   string trades = "";
   for (int i = from; i < to; i++)
   {
      if (i > from) trades += ",";
      trades += items[i];
   }

   string hb = "null";
   string hbId = HeartbeatId();
   string hbKey = StableHash(hbId + "|" + I((int)TimeCurrent() / 3600));
   if (withHeartbeat)
      hb = HeartbeatJson(hbId);

   string payload = StringConcatenate(
      "{\"platform\":", J(PLATFORM),
      ",\"account\":", AccountJson(),
      ",\"trades\":[", trades, "]",
      ",\"heartbeat\":", hb,
      "}");

   // Idempotency key for the whole batch: stable for identical content, so a
   // retry after a timeout cannot create duplicates even if the first POST
   // was actually accepted by the server.
   string batchSeed = PLATFORM + "|" + I(AccountNumber()) + "|";
   for (int k = from; k < to; k++)
      batchSeed += g_recExt[k] + ":" + g_recKey[k] + ";";
   batchSeed += "|hb:" + hbId;
   string batchKey = StableHash(batchSeed);

   g_lastAttempt = TimeCurrent();

   if (InpDryRun)
   {
      WriteDryRun(payload, batchKey);
      for (int d = from; d < to; d++)
         UpsertState(g_recExt[d], g_recKey[d]);
      if (withHeartbeat) UpsertState(hbId, hbKey);
      g_lastResult = 200;
      g_lastSent += count;
      g_lastMessage = "dry-run wrote " + I(count) + " trade(s)";
      Log(2, g_lastMessage + " to " + DRYRUN_FILE);
      return;
   }

   int code = PostPayload(payload, batchKey);
   g_lastResult = code;

   if (code == 200 || code == 201 || code == 409)
   {
      for (int s = from; s < to; s++)
         UpsertState(g_recExt[s], g_recKey[s]);
      if (withHeartbeat) UpsertState(hbId, hbKey);
      g_lastSent += count;
      g_lastMessage = (code == 409 ? "already applied (409)" : "synced") + " " + I(count) + " trade(s)";
      if (code == 409) Log(2, "API reported duplicate (409) - marked as already applied.");
      Log(2, g_lastMessage);
   }
   else
      g_lastMessage = "HTTP " + I(code) + " - will retry next interval";
}

//--------------------------------------------------------------------
// MAIN SYNC CYCLE
//--------------------------------------------------------------------
void RunSync()
{
   // WebRequest is unavailable in the Strategy Tester. Calling it there always
   // fails with error 4066, so we refuse to run and show a clear message instead.
   if (IsTesting())
   {
      Comment("WebRequest is not available in Strategy Tester. Use a demo terminal + mock API.");
      return;
   }
   if (StringLen(InpApiKey) == 0)
   {
      g_lastMessage = "API key is empty";
      Log(1, "InpApiKey is empty - set a valid user API key in the EA inputs.");
      UpdateComment();
      return;
   }

   CollectTrades();

   int pending[];
   ArrayResize(pending, 0);
   for (int i = 0; i < ArraySize(g_recJson); i++)
   {
      int idx = FindState(g_recExt[i]);
      if (idx < 0 || g_stateKey[idx] != g_recKey[i])
      {
         int n = ArraySize(pending);
         ArrayResize(pending, n + 1);
         pending[n] = i;
      }
   }
   g_lastSkipped = ArraySize(g_recJson) - ArraySize(pending);

   bool hbDue = HeartbeatDue();
   if (ArraySize(pending) == 0 && !hbDue)
   {
      g_lastMessage = "up to date";
      Log(3, "Nothing to sync (" + I(g_lastSkipped) + " unchanged record(s)).");
      UpdateComment();
      return;
   }

   // Batching: send at most InpMaxBatchSize records per request.
   int total = ArraySize(pending);
   int offset = 0;
   bool first = true;
   while (offset < total)
   {
      int take = InpMaxBatchSize;
      if (take <= 0) take = 25;
      if (offset + take > total) take = total - offset;

      string batchItems[];
      ArrayResize(batchItems, take);
      for (int b = 0; b < take; b++)
         batchItems[b] = g_recJson[pending[offset + b]];

      SendBatch(batchItems, 0, take, first && hbDue);
      offset += take;
      first = false;
   }

   // Heartbeat-only request when there are no trade changes.
   if (total == 0 && hbDue)
   {
      string empty[];
      SendBatch(empty, 0, 0, true);
   }

   UpdateComment();
}

//--------------------------------------------------------------------
// EVENT HANDLERS
//--------------------------------------------------------------------
int OnInit()
{
   if (IsTesting())
   {
      Comment("WebRequest is not available in Strategy Tester. Use demo terminal + mock API.");
      // We intentionally return before EventSetTimer: there is nothing to do
      // in the tester, but the EA still loads without an initialization error.
      return INIT_SUCCEEDED;
   }

   if (InpApiBaseUrl == "" || InpApiKey == "")
   {
      Print("LE_JOURNAL_MT4 ERROR: set InpApiBaseUrl and InpApiKey before attaching the EA.");
      return INIT_PARAMETERS_INCORRECT;
   }

   LoadState();
   if (InpAutoSync)
      EventSetTimer(InpSyncIntervalSec > 0 ? InpSyncIntervalSec : 60);

   g_lastMessage = "ready - waiting for first sync";
   Log(2, "Initialized. Platform=MT4, interval=" + I(InpSyncIntervalSec) +
           "s, history=" + I(InpHistoryDays) + "d, dryRun=" + (InpDryRun ? "yes" : "no"));
   UpdateComment();
   RunSync();   // immediate first sync on attach
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
   Log(2, "EA removed. Reason=" + I(reason));
}

void OnTick()
{
   // The timer drives synchronization; ticks only refresh the on-chart status.
   // A tick-triggered sync would be far too frequent and would spam the API.
   UpdateComment();
}

void OnTimer()
{
   if (!InpAutoSync) return;
   RunSync();
}
//+------------------------------------------------------------------+
