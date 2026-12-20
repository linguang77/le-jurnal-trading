//+------------------------------------------------------------------+
//|                                        LE_JURNAL_MT5_SYNC.mq5      |
//|                     LE JURNAL TRADING - MetaTrader 5 integration   |
//|                                                                  |
//|  IMPORTANT - NO DOUBLE COUNTING                                   |
//|  Realized trades are built ONLY from DEAL_ENTRY_OUT deals.        |
//|  Open positions (record_type="position") and pending orders       |
//|  (record_type="order") are snapshots with count_as_trade=false.   |
//|  Orders and deals are never merged into the same journal trade.   |
//+------------------------------------------------------------------+
#property copyright "LE JURNAL TRADING"
#property link      "https://example.invalid/le-jurnal-trading"
#property version   "1.0.0"
#property strict
#property description "Sync MT5 closed deals, open positions and pending orders to LE JURNAL TRADING via WebRequest."

#include <Trade/AccountInfo.mqh>

//--------------------------------------------------------------------
// INPUTS (equivalent to the MT4 EA)
//--------------------------------------------------------------------
input string InpApiBaseUrl      = "https://api.example.com"; // API base URL (https://host, NO trailing path)
input string InpApiKey          = "";                        // User API key (SECRET - never written to logs)
input string InpAccountLabel    = "MT5 Account";             // Friendly label shown in the journal
input int    InpSyncIntervalSec = 60;                        // Sync interval in seconds (OnTimer)
input int    InpHistoryDays     = 30;                        // How many days of deal history to scan
input bool   InpAutoSync        = true;                      // Enable automatic syncing
input int    InpMaxBatchSize    = 25;                        // Maximum records per HTTP request
input int    InpRetryAttempts   = 3;                         // Retry attempts for transient errors
input int    InpTimeoutMs       = 10000;                     // WebRequest timeout in milliseconds
input int    InpLogLevel        = 2;                         // 0=none 1=error 2=info 3=debug
input bool   InpDryRun          = true;                      // true = write payload to file, send nothing

//--------------------------------------------------------------------
// CONSTANTS
//--------------------------------------------------------------------
#define STATE_FILE   "LE_JOURNAL_MT5_state.csv"
#define DRYRUN_FILE  "LE_JOURNAL_MT5_payload.jsonl"
#define ENDPOINT     "/api/integrations/mt/sync"
#define PLATFORM     "MT5"
#define MAX_BODY_LOG 600

//--------------------------------------------------------------------
// GLOBAL STATE
//--------------------------------------------------------------------
string g_stateId[];
string g_stateKey[];
string g_recJson[];
string g_recExt[];
string g_recKey[];

datetime g_lastAttempt = 0;
int      g_lastResult  = 0;
int      g_lastSent    = 0;
int      g_lastSkipped = 0;
int      g_lastTradeSync = 0;
string   g_lastMessage = "initialized";

//--------------------------------------------------------------------
// LOGGING (the API key is NEVER passed to any of these functions)
//--------------------------------------------------------------------
void Log(int level, string message)
{
   if (InpLogLevel < level)
      return;
   string prefix = "LE_JOURNAL_MT5";
   if (level == 1) prefix += " ERROR";
   else if (level == 2) prefix += " INFO";
   else prefix += " DEBUG";
   Print(prefix, ": ", message);
}

void UpdateComment()
{
   string text = "LE JURNAL TRADING - MT5 Sync\n";
   text += "Status      : " + g_lastMessage + "\n";
   text += "Last HTTP   : " + IntegerToString(g_lastResult) + "\n";
   text += "Sent/Skipped: " + IntegerToString(g_lastSent) + "/" + IntegerToString(g_lastSkipped) + "\n";
   text += "Last attempt: " + TimeToString(g_lastAttempt, TIME_DATE | TIME_MINUTES) + "\n";
   text += "Mode        : " + (InpDryRun ? "DRY RUN (no network)" : "LIVE") + "\n";
   text += "Auto sync   : " + (InpAutoSync ? "ON" : "OFF") + "\n";
   text += "Deals only for realized P&L; positions/orders are snapshots.";
   Comment(text);
}

//--------------------------------------------------------------------
// STRING / JSON HELPERS - MQL5 has no native JSON serializer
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
// Quotes, backslash, short control escapes and \uXXXX for all non-ASCII code units.
// Surrogate pairs are emitted as two \uXXXX escapes; JSON parsers recombine them.
string JsonEscape(const string value)
{
   int len = StringLen(value);
   string out = "";
   for (int i = 0; i < len; i++)
   {
      ushort c = StringGetCharacter(value, i);
      switch ((int)c)
      {
         case 34: out += "\\\""; break;
         case 92: out += "\\\\"; break;
         case 8:  out += "\\b";  break;
         case 9:  out += "\\t";  break;
         case 10: out += "\\n";  break;
         case 12: out += "\\f";  break;
         case 13: out += "\\r";  break;
         default:
            if (c < 0x20 || c > 0x7E)
               out += "\\u" + Hex4(c);
            else
               out += CharToString((uchar)c);
            break;
      }
   }
   return out;
}

string J(const string value)          { return "\"" + JsonEscape(value) + "\""; }
string D(const double value, int dp)  { return DoubleToString(value, dp); }
string I(const long value)            { return IntegerToString(value); }
string U(const ulong value)           { return IntegerToString((long)value); }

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
// PERSISTENT STATE (MQL5/Files/LE_JOURNAL_MT5_state.csv)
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
      FileWrite(handle, g_stateId[i] + "," + g_stateKey[i] + "," + I((long)TimeCurrent()));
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

//--------------------------------------------------------------------
// ENUM TO TEXT
//--------------------------------------------------------------------
string DealTypeText(int type)
{
   if (type == DEAL_TYPE_BUY)  return "buy";
   if (type == DEAL_TYPE_SELL) return "sell";
   return "other";                       // balance, credit, dividend, etc.
}

string PositionTypeText(ENUM_POSITION_TYPE type)
{
   return (type == POSITION_TYPE_BUY) ? "buy" : "sell";
}

string OrderTypeText(ENUM_ORDER_TYPE type)
{
   switch (type)
   {
      case ORDER_TYPE_BUY_LIMIT:       return "buy_limit";
      case ORDER_TYPE_SELL_LIMIT:      return "sell_limit";
      case ORDER_TYPE_BUY_STOP:        return "buy_stop";
      case ORDER_TYPE_SELL_STOP:       return "sell_stop";
      case ORDER_TYPE_BUY_STOP_LIMIT:  return "buy_stop_limit";
      case ORDER_TYPE_SELL_STOP_LIMIT: return "sell_stop_limit";
      default:                         return "unknown";
   }
}

string AccountJson(CAccountInfo &account)
{
   string s = "{";
   s += "\"platform\":" + J(PLATFORM) + ",";
   s += "\"label\":"    + J(InpAccountLabel) + ",";
   s += "\"number\":"   + U((ulong)account.Login()) + ",";
   s += "\"balance\":"  + D(account.Balance(), 2) + ",";
   s += "\"equity\":"   + D(account.Equity(), 2) + ",";
   s += "\"currency\":" + J(account.Currency()) + ",";
   s += "\"server\":"   + J(account.Server()) + ",";
   s += "\"broker\":"   + J(account.Company()) + ",";
   s += "\"name\":"     + J(account.Name()) + ",";
   s += "\"leverage\":" + I((long)account.Leverage());
   s += "}";
   return s;
}

//--------------------------------------------------------------------
// DEAL SCAN - realized trades come from OUT deals only
//--------------------------------------------------------------------
bool IsCloseEntry(ENUM_DEAL_ENTRY entry)
{
   // DEAL_ENTRY_INOUT closes one position and opens a reversed one in a single
   // deal; OUT_BY is a close by opposite position. Both represent a realized
   // result, so they are included exactly once here.
   return (entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY || entry == DEAL_ENTRY_INOUT);
}

bool IsOpenEntry(ENUM_DEAL_ENTRY entry)
{
   return (entry == DEAL_ENTRY_IN || entry == DEAL_ENTRY_INOUT);
}

void ScanHistoryDeals(CAccountInfo &account)
{
   datetime from = TimeCurrent() - InpHistoryDays * 86400;
   datetime to   = TimeCurrent() + 1;
   if (!HistorySelect(from, to))
   {
      Log(1, "HistorySelect failed. Error=" + I(GetLastError()));
      return;
   }

   int total = HistoryDealsTotal();

   // Pass 1: remember every IN deal by position id so an OUT deal can be
   // matched to its entry (entry price/time/volume/side).
   ulong    posId[];
   ulong    inTicket[];
   double   inPrice[];
   double   inVolume[];
   datetime inTime[];
   int      inType[];
   string   inSymbol[];
   ArrayResize(posId, 0);

   for (int i = 0; i < total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if (ticket == 0) continue;
      int type = (int)HistoryDealGetInteger(ticket, DEAL_TYPE);
      if (type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;
      ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(ticket, DEAL_ENTRY);
      if (!IsOpenEntry(entry)) continue;

      ulong pid = (ulong)HistoryDealGetInteger(ticket, DEAL_POSITION_ID);
      datetime dt = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);

      int idx = -1;
      for (int k = 0; k < ArraySize(posId); k++)
         if (posId[k] == pid) { idx = k; break; }   // first IN for this position

      if (idx < 0)
      {
         idx = ArraySize(posId);
         ArrayResize(posId, idx + 1);
         ArrayResize(inTicket, idx + 1);
         ArrayResize(inPrice, idx + 1);
         ArrayResize(inVolume, idx + 1);
         ArrayResize(inTime, idx + 1);
         ArrayResize(inType, idx + 1);
         ArrayResize(inSymbol, idx + 1);
         posId[idx]    = pid;
         inTicket[idx] = ticket;
         inPrice[idx]  = HistoryDealGetDouble(ticket, DEAL_PRICE);
         inVolume[idx] = HistoryDealGetDouble(ticket, DEAL_VOLUME);
         inTime[idx]   = dt;
         inType[idx]   = type;
         inSymbol[idx] = HistoryDealGetString(ticket, DEAL_SYMBOL);
      }
      else if (dt < inTime[idx])
      {
         // Keep the earliest entry if deals arrive out of order.
         inTicket[idx] = ticket;
         inPrice[idx]  = HistoryDealGetDouble(ticket, DEAL_PRICE);
         inVolume[idx] = HistoryDealGetDouble(ticket, DEAL_VOLUME);
         inTime[idx]   = dt;
         inType[idx]   = type;
         inSymbol[idx] = HistoryDealGetString(ticket, DEAL_SYMBOL);
      }
   }

   // Pass 2: emit one journal trade for each closing deal.
   for (int j = 0; j < total; j++)
   {
      ulong ticket = HistoryDealGetTicket(j);
      if (ticket == 0) continue;
      int type = (int)HistoryDealGetInteger(ticket, DEAL_TYPE);
      if (type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;
      ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(ticket, DEAL_ENTRY);
      if (!IsCloseEntry(entry)) continue;

      ulong pid   = (ulong)HistoryDealGetInteger(ticket, DEAL_POSITION_ID);
      double exitPrice = HistoryDealGetDouble(ticket, DEAL_PRICE);
      double volume    = HistoryDealGetDouble(ticket, DEAL_VOLUME);
      double profit    = HistoryDealGetDouble(ticket, DEAL_PROFIT);
      double swap      = HistoryDealGetDouble(ticket, DEAL_SWAP);
      double commission= HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      datetime exitTime= (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);
      int magic        = (int)HistoryDealGetInteger(ticket, DEAL_MAGIC);
      string symbol    = HistoryDealGetString(ticket, DEAL_SYMBOL);
      string comment   = HistoryDealGetString(ticket, DEAL_COMMENT);

      double entryPrice = exitPrice;                 // fallback if IN deal is missing
      datetime entryTime = exitTime;
      int sideType = type;
      string entrySymbol = symbol;
      double entryVolume = volume;
      for (int m = 0; m < ArraySize(posId); m++)
      {
         if (posId[m] == pid)
         {
            entryPrice  = inPrice[m];
            entryTime   = inTime[m];
            sideType    = inType[m];
            entrySymbol = inSymbol[m];
            entryVolume = inVolume[m];
            break;
         }
      }

      string ext = PLATFORM + "_" + U((ulong)account.Login()) + "_" + U(ticket);
      string lastModified = I((long)exitTime) + "|" + D(profit, 2) + "|" +
                            D(swap, 2) + "|" + D(commission, 2) + "|" + D(volume, 2);
      string key = StableHash(ext + "|" + lastModified);

      string s = "{";
      s += "\"external_id\":"  + J(ext) + ",";
      s += "\"record_type\":"  + J("trade") + ",";       // the ONLY counted record type
      s += "\"count_as_trade\":" + "true" + ",";
      s += "\"status\":"       + J("closed") + ",";
      s += "\"deal_ticket\":"  + J(U(ticket)) + ",";
      s += "\"position_id\":"  + J(U(pid)) + ",";
      s += "\"symbol\":"       + J(symbol) + ",";
      s += "\"entry_symbol\":" + J(entrySymbol) + ",";
      s += "\"type\":"         + J(DealTypeText(sideType)) + ",";
      s += "\"volume\":"       + D(volume, 2) + ",";
      s += "\"entry_volume\":" + D(entryVolume, 2) + ",";
      s += "\"entry_price\":"  + D(entryPrice, Digits()) + ",";
      s += "\"entry_time\":"   + I((long)entryTime) + ",";
      s += "\"exit_price\":"   + D(exitPrice, Digits()) + ",";
      s += "\"exit_time\":"    + I((long)exitTime) + ",";
      s += "\"commission\":"   + D(commission, 2) + ",";
      s += "\"swap\":"         + D(swap, 2) + ",";
      s += "\"profit\":"       + D(profit, 2) + ",";
      s += "\"magic\":"        + I((long)magic) + ",";
      s += "\"comment\":"      + J(comment);
      s += "}";
      AddRecord(s, ext, key);
   }
}

//--------------------------------------------------------------------
// OPEN POSITIONS - snapshots only, never counted as realized trades
//--------------------------------------------------------------------
void ScanPositions(CAccountInfo &account)
{
   for (int i = 0; i < PositionsTotal(); i++)
   {
      ulong ticket = PositionGetTicket(i);
      if (ticket == 0) continue;
      // Select by ticket, not by symbol: hedging accounts can hold several
      // positions on the same symbol and symbol-based selection would pick the
      // wrong one (and duplicate records).
      if (!PositionSelectByTicket(ticket)) continue;
      string symbol = PositionGetString(POSITION_SYMBOL);

      ulong pid    = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      ENUM_POSITION_TYPE ptype = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
      double volume = PositionGetDouble(POSITION_VOLUME);
      double price  = PositionGetDouble(POSITION_PRICE_OPEN);
      datetime open = (datetime)PositionGetInteger(POSITION_TIME);
      int magic     = (int)PositionGetInteger(POSITION_MAGIC);

      string ext = PLATFORM + "_" + U((ulong)account.Login()) + "_POS_" + U(pid);
      // Stable properties only: live profit/price must not rotate the key each tick.
      string lastModified = I((long)open) + "|" + D(volume, 2) + "|" + D(price, Digits()) + "|" +
                            D(PositionGetDouble(POSITION_SL), Digits()) + "|" +
                            D(PositionGetDouble(POSITION_TP), Digits()) + "|" + I((long)magic);
      string key = StableHash(ext + "|" + lastModified);

      string s = "{";
      s += "\"external_id\":"  + J(ext) + ",";
      s += "\"record_type\":"  + J("position") + ",";
      s += "\"count_as_trade\":" + "false" + ",";
      s += "\"status\":"       + J("open") + ",";
      s += "\"position_id\":"  + J(U(pid)) + ",";
      s += "\"position_ticket\":" + J(U(ticket)) + ",";
      s += "\"symbol\":"       + J(symbol) + ",";
      s += "\"type\":"         + J(PositionTypeText(ptype)) + ",";
      s += "\"volume\":"       + D(volume, 2) + ",";
      s += "\"open_price\":"   + D(price, Digits()) + ",";
      s += "\"open_time\":"    + I((long)open) + ",";
      s += "\"stop_loss\":"    + D(PositionGetDouble(POSITION_SL), Digits()) + ",";
      s += "\"take_profit\":"  + D(PositionGetDouble(POSITION_TP), Digits()) + ",";
      s += "\"profit\":"       + D(PositionGetDouble(POSITION_PROFIT), 2) + ",";
      s += "\"swap\":"         + D(PositionGetDouble(POSITION_SWAP), 2) + ",";
      // Commission is a deal-level value in MT5; it is reported on the closing
      // deal record ("trade"), not on this position snapshot.
      s += "\"magic\":"        + I((long)magic);
      s += "}";
      AddRecord(s, ext, key);
   }
}

//--------------------------------------------------------------------
// PENDING ORDERS - snapshots only, backend MUST NOT count as trades
//--------------------------------------------------------------------
void ScanPendingOrders(CAccountInfo &account)
{
   for (int i = 0; i < OrdersTotal(); i++)
   {
      ulong ticket = OrderGetTicket(i);
      if (ticket == 0) continue;
      if (!OrderSelect(ticket)) continue;

      ENUM_ORDER_TYPE otype = (ENUM_ORDER_TYPE)OrderGetInteger(ORDER_TYPE);
      datetime setup = (datetime)OrderGetInteger(ORDER_TIME_SETUP);
      double price  = OrderGetDouble(ORDER_PRICE_OPEN);
      double volume = OrderGetDouble(ORDER_VOLUME_CURRENT);
      int magic     = (int)OrderGetInteger(ORDER_MAGIC);

      string ext = PLATFORM + "_" + U((ulong)account.Login()) + "_ORD_" + U(ticket);
      string lastModified = I((long)setup) + "|" + D(price, Digits()) + "|" + D(volume, 2) + "|" +
                            D(OrderGetDouble(ORDER_SL), Digits()) + "|" +
                            D(OrderGetDouble(ORDER_TP), Digits()) + "|" + I((long)magic);
      string key = StableHash(ext + "|" + lastModified);

      string s = "{";
      s += "\"external_id\":"  + J(ext) + ",";
      s += "\"record_type\":"  + J("order") + ",";        // distinct from "trade"
      s += "\"count_as_trade\":" + "false" + ",";
      s += "\"status\":"       + J("pending") + ",";
      s += "\"order_ticket\":" + J(U(ticket)) + ",";
      s += "\"symbol\":"       + J(OrderGetString(ORDER_SYMBOL)) + ",";
      s += "\"type\":"         + J(OrderTypeText(otype)) + ",";
      s += "\"volume\":"       + D(volume, 2) + ",";
      s += "\"price\":"        + D(price, Digits()) + ",";
      s += "\"setup_time\":"   + I((long)setup) + ",";
      s += "\"stop_loss\":"    + D(OrderGetDouble(ORDER_SL), Digits()) + ",";
      s += "\"take_profit\":"  + D(OrderGetDouble(ORDER_TP), Digits()) + ",";
      s += "\"magic\":"        + I((long)magic);
      s += "}";
      AddRecord(s, ext, key);
   }
}

//--------------------------------------------------------------------
// HEARTBEAT - account snapshot on interval, de-duplicated per hour
//--------------------------------------------------------------------
string HeartbeatId(CAccountInfo &account)
{
   return PLATFORM + "_" + U((ulong)account.Login()) + "_HB_" +
          TimeToString(TimeCurrent(), TIME_DATE | TIME_HOURS);
}

bool HeartbeatDue(CAccountInfo &account)
{
   return FindState(HeartbeatId(account)) < 0;
}

string HeartbeatJson(const string id)
{
   string s = "{";
   s += "\"external_id\":" + J(id) + ",";
   s += "\"record_type\":" + J("heartbeat") + ",";
   s += "\"count_as_trade\":" + "false" + ",";
   s += "\"time\":"        + I((long)TimeCurrent());
   s += "}";
   return s;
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
int PostPayload(const string payload, const string idempotencyKey, CAccountInfo &account)
{
   string url = NormalizeBaseUrl(InpApiBaseUrl) + ENDPOINT;

   string headers[6];
   headers[0] = "Content-Type: application/json";
   headers[1] = "Accept: application/json";
   headers[2] = "X-Api-Key: " + InpApiKey;
   headers[3] = "X-Idempotency-Key: " + idempotencyKey;
   headers[4] = "X-Platform: " + PLATFORM;
   headers[5] = "X-Account-Id: " + U((ulong)account.Login());
   // headers[2] holds the secret. It is only transmitted, never logged.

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
   FileWrite(handle, "{\"idempotency_key\":" + J(idempotencyKey) +
                     ",\"api_key\":\"<redacted>\",\"payload\":" + payload + "}");
   FileClose(handle);
}

//--------------------------------------------------------------------
// BATCH SEND
//--------------------------------------------------------------------
void SendBatch(string &items[], int from, int to, bool withHeartbeat,
               CAccountInfo &account, const string heartbeatId)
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
   string hbKey = StableHash(heartbeatId + "|" + I((long)(TimeCurrent() / 3600)));
   if (withHeartbeat)
      hb = HeartbeatJson(heartbeatId);

   string payload = "{";
   payload += "\"platform\":" + J(PLATFORM) + ",";
   payload += "\"account\":" + AccountJson(account) + ",";
   payload += "\"trades\":[" + trades + "],";
   payload += "\"heartbeat\":" + hb;
   payload += "}";

   string batchSeed = PLATFORM + "|" + U((ulong)account.Login()) + "|";
   for (int k = from; k < to; k++)
      batchSeed += g_recExt[k] + ":" + g_recKey[k] + ";";
   batchSeed += "|hb:" + heartbeatId;
   string batchKey = StableHash(batchSeed);

   g_lastAttempt = TimeCurrent();

   if (InpDryRun)
   {
      WriteDryRun(payload, batchKey);
      for (int d = from; d < to; d++)
         UpsertState(g_recExt[d], g_recKey[d]);
      if (withHeartbeat) UpsertState(heartbeatId, hbKey);
      g_lastResult = 200;
      g_lastSent += count;
      g_lastMessage = "dry-run wrote " + I(count) + " record(s)";
      Log(2, g_lastMessage + " to " + DRYRUN_FILE);
      return;
   }

   int code = PostPayload(payload, batchKey, account);
   g_lastResult = code;

   if (code == 200 || code == 201 || code == 409)
   {
      for (int s = from; s < to; s++)
         UpsertState(g_recExt[s], g_recKey[s]);
      if (withHeartbeat) UpsertState(heartbeatId, hbKey);
      g_lastSent += count;
      g_lastMessage = (code == 409 ? "already applied (409)" : "synced") + " " + I(count) + " record(s)";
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
   // WebRequest is unavailable in the Strategy Tester (error 4066). Fail fast
   // with a clear message rather than silently pretending the sync worked.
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

   CAccountInfo account;
   ArrayResize(g_recJson, 0);
   ArrayResize(g_recExt, 0);
   ArrayResize(g_recKey, 0);

   ScanHistoryDeals(account);
   ScanPositions(account);
   ScanPendingOrders(account);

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

   bool hbDue = HeartbeatDue(account);
   string hbId = HeartbeatId(account);

   if (ArraySize(pending) == 0 && !hbDue)
   {
      g_lastMessage = "up to date";
      Log(3, "Nothing to sync (" + I(g_lastSkipped) + " unchanged record(s)).");
      UpdateComment();
      return;
   }

   int total = ArraySize(pending);
   int offset = 0;
   bool first = true;
   int batchSize = InpMaxBatchSize > 0 ? InpMaxBatchSize : 25;

   while (offset < total)
   {
      int take = batchSize;
      if (offset + take > total) take = total - offset;

      string batchItems[];
      ArrayResize(batchItems, take);
      for (int b = 0; b < take; b++)
         batchItems[b] = g_recJson[pending[offset + b]];

      SendBatch(batchItems, 0, take, first && hbDue, account, hbId);
      offset += take;
      first = false;
   }

   if (total == 0 && hbDue)
   {
      string empty[];
      SendBatch(empty, 0, 0, true, account, hbId);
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
      return INIT_SUCCEEDED;
   }

   if (InpApiBaseUrl == "" || InpApiKey == "")
   {
      Print("LE_JOURNAL_MT5 ERROR: set InpApiBaseUrl and InpApiKey before attaching the EA.");
      return INIT_PARAMETERS_INCORRECT;
   }

   LoadState();
   if (InpAutoSync)
      EventSetTimer(InpSyncIntervalSec > 0 ? InpSyncIntervalSec : 60);

   g_lastMessage = "ready - waiting for first sync";
   Log(2, "Initialized. Platform=MT5, interval=" + I(InpSyncIntervalSec) +
           "s, history=" + I(InpHistoryDays) + "d, dryRun=" + (InpDryRun ? "yes" : "no"));
   UpdateComment();
   RunSync();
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
   UpdateComment();
}

void OnTrade()
{
   // Trade events can burst (partial fills). Debounce to at most one scan / 2s;
   // the timer will catch anything that falls outside the window.
   if (TimeCurrent() - g_lastTradeSync < 2)
      return;
   g_lastTradeSync = TimeCurrent();
   Log(3, "OnTrade triggered a sync scan.");
   RunSync();
}

void OnTimer()
{
   if (!InpAutoSync) return;
   RunSync();
}
//+------------------------------------------------------------------+
