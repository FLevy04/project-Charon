// Gacha 2.0 — kirim bet ke Bank, tampilkan hasil bersih (tanpa totalan).
using System;
using System.Net.Http;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    private const string BankBase = "http://localhost:4440";
    private const int MinBet = 100;
    private static DateTime _lastGachaTime = DateTime.MinValue;
    private const int CooldownSeconds = 10;

    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("QuartiaApiKey") ?? "";
        if (string.IsNullOrEmpty(apiKey))
        {
            CPH.LogInfo("[Bank|Gacha] ERROR: Global 'QuartiaApiKey' kosong.");
            return false;
        }

        string userName = args.ContainsKey("userName") ? args["userName"].ToString() : "";
        string rawInput = args.ContainsKey("input0") ? args["input0"].ToString() : "";

        if ((DateTime.Now - _lastGachaTime).TotalSeconds < CooldownSeconds)
        {
            CPH.SendYouTubeMessage($"@{userName}, tolong jangan spam ya, alat pengganda amoeba ini butuh waktu untuk dingin! ❄️");
            return false;
        }

        int currentBalance = GetBalance(apiKey, userName);
        int betAmount;
        if (rawInput.ToLower() == "all" || rawInput.ToLower() == "allin")
            betAmount = currentBalance;
        else if (!int.TryParse(rawInput, out betAmount))
        {
            CPH.SendYouTubeMessage($"@{userName}, format salah! Ketik !gacha <jumlah> atau !gacha all");
            return false;
        }

        if (betAmount < MinBet)
        {
            CPH.SendYouTubeMessage($"@{userName}, untuk menghindari spam, minimal gacha {MinBet} ya kak ~");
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
                HttpResponseMessage resp = client.PostAsync(BankBase + "/api/gacha", content)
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
                        ? $"@{userName}, Selamat! poin yang didapat sejumlah {won:N0} ✨"
                        : $"@{userName}, Yah, kamu kehilangan {(-won):N0} poin 🔥";
                    CPH.SendYouTubeMessage(message);

                    int decayLost = (int)(j["decay"]?["lost"] ?? 0);
                    if (decayLost > 0)
                        CPH.SendYouTubeMessage($"@{userName}, sepertinya {decayLost:N0} poin kamu basi 🥀");

                    CPH.SetArgument("gachaResult", result);
                    CPH.SetArgument("newPoints", newBalance);
                    CPH.SetArgument("profit", won);
                    return true;
                }

                if (status == 402)
                    CPH.SendYouTubeMessage($"Maaf @{userName}, poin kamu kurang untuk gacha {betAmount:N0}.");
                else
                    CPH.SendYouTubeMessage($"@{userName}, gacha gagal ({status}).");
                return true;
            }
        }
        catch (Exception ex)
        {
            CPH.LogInfo($"[Bank|Gacha] ERROR: {ex.Message}");
            CPH.SendYouTubeMessage($"@{userName}, mesin gacha sedang bermasalah, coba lagi nanti.");
            return false;
        }
    }

    private static int GetBalance(string apiKey, string userName)
    {
        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                string url = BankBase + "/api/balance/" + Uri.EscapeDataString(userName);
                HttpResponseMessage resp = client.GetAsync(url).GetAwaiter().GetResult();
                if ((int)resp.StatusCode != 200) return 0;
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                return (int)JObject.Parse(body)["balance"];
            }
        }
        catch { return 0; }
    }
}
