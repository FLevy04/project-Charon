// Gacha 2.0 — send the bet to Charon Bank and display the net result (no totals).
using System;
using System.Net.Http;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    private const int MinBet = 100;
    private static DateTime _lastGachaTime = DateTime.MinValue;
    private const int CooldownSeconds = 10;

    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("CharonApiKey") ?? "";
        string bankBase = (CPH.GetGlobalVar<string>("CharonBankUrl") ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(apiKey) || string.IsNullOrEmpty(bankBase))
        {
            CPH.LogInfo("[Charon|Gacha] ERROR: Global variable 'CharonApiKey' or 'CharonBankUrl' is empty.");
            return false;
        }

        string userName = args.ContainsKey("userName") ? args["userName"].ToString() : "";
        string rawInput = args.ContainsKey("input0") ? args["input0"].ToString() : "";

        if ((DateTime.Now - _lastGachaTime).TotalSeconds < CooldownSeconds)
        {
            CPH.SendYouTubeMessage($"@{userName}, please don't spam — this amoeba multiplier machine needs time to cool down! ❄️");
            return false;
        }

        int currentBalance = GetBalance(bankBase, apiKey, userName);
        int betAmount;
        if (rawInput.ToLower() == "all" || rawInput.ToLower() == "allin")
            betAmount = currentBalance;
        else if (!int.TryParse(rawInput, out betAmount))
        {
            CPH.SendYouTubeMessage($"@{userName}, wrong format! Type !gacha <amount> or !gacha all");
            return false;
        }

        if (betAmount < MinBet)
        {
            CPH.SendYouTubeMessage($"@{userName}, to prevent spam the minimum gacha bet is {MinBet} points ~");
            return false;
        }

        var payload = new { username = userName, bet = betAmount };
        string json = JsonConvert.SerializeObject(payload);

        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                HttpResponseMessage resp = client.PostAsync(bankBase + "/api/gacha", content)
                                              .GetAwaiter().GetResult();
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                int status = (int)resp.StatusCode;
                CPH.SetArgument("HttpStatus", status);
                CPH.SetArgument("HttpBody", body);

                if (status == 200)
                {
                    var j = JObject.Parse(body);
                    int won = (int)j["won"];
                    string result = (string)j["result"];
                    int newBalance = (int)j["balance"];
                    _lastGachaTime = DateTime.Now;

                    string message = won >= 0
                        ? $"@{userName}, congrats! You gained {won:N0} points ✨"
                        : $"@{userName}, ouch — you lost {(-won):N0} points 🔥";
                    CPH.SendYouTubeMessage(message);

                    int decayLost = (int)(j["decay"]?["lost"] ?? 0);
                    if (decayLost > 0)
                        CPH.SendYouTubeMessage($"@{userName}, it looks like {decayLost:N0} of your points went stale 🥀");

                    CPH.SetArgument("gachaResult", result);
                    CPH.SetArgument("newPoints", newBalance);
                    CPH.SetArgument("profit", won);
                    return true;
                }

                if (status == 402)
                    CPH.SendYouTubeMessage($"Sorry @{userName}, you don't have enough points for a {betAmount:N0}-point gacha.");
                else
                    CPH.SendYouTubeMessage($"@{userName}, gacha failed ({status}).");
                return true;
            }
        }
        catch (Exception ex)
        {
            CPH.LogInfo($"[Charon|Gacha] ERROR: {ex.Message}");
            CPH.SendYouTubeMessage($"@{userName}, the gacha machine is having issues — please try again later.");
            return false;
        }
    }

    private static int GetBalance(string bankBase, string apiKey, string userName)
    {
        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                string url = bankBase + "/api/balance/" + Uri.EscapeDataString(userName);
                HttpResponseMessage resp = client.GetAsync(url).GetAwaiter().GetResult();
                if ((int)resp.StatusCode != 200) return 0;
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                return (int)JObject.Parse(body)["balance"];
            }
        }
        catch { return 0; }
    }
}
