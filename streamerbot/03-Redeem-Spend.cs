// Redeem logic — atomically deduct points through Charon Bank (replaces check & deduct block).
using System;
using System.Net.Http;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("CharonApiKey") ?? "";
        string bankBase = (CPH.GetGlobalVar<string>("CharonBankUrl") ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(apiKey) || string.IsNullOrEmpty(bankBase))
        {
            CPH.LogInfo("[Charon|Redeem] ERROR: Global variable 'CharonApiKey' or 'CharonBankUrl' is empty.");
            CPH.SetArgument("SpentOk", "False");
            return true;
        }

        int pointsCost = ReadPointsCost();
        if (pointsCost <= 0)
        {
            CPH.LogInfo("[Charon|Redeem] ERROR: Invalid PointsCost.");
            CPH.SetArgument("SpentOk", "False");
            return true;
        }

        string userName = args["userName"].ToString();
        var payload = new { username = userName, amount = pointsCost, reason = "redeem" };
        string json = JsonConvert.SerializeObject(payload);

        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                HttpResponseMessage resp = client.PostAsync(bankBase + "/api/spend", content)
                                              .GetAwaiter().GetResult();
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                int status = (int)resp.StatusCode;
                CPH.SetArgument("HttpStatus", status);
                CPH.SetArgument("HttpBody", body);

                if (status == 200)
                {
                    var j = JObject.Parse(body);
                    int newBalance = (int)j["balance"];
                    CPH.SetArgument("NewPoints", newBalance);
                    CPH.SetArgument("SpentOk", "True");

                    int decayLost = (int)(j["decay"]?["lost"] ?? 0);
                    if (decayLost > 0)
                        CPH.SendYouTubeMessage($"@{userName}, it looks like {decayLost:N0} of your points went stale 🥀");
                    return true;
                }

                CPH.SetArgument("SpentOk", "False");
                return true;
            }
        }
        catch (Exception ex)
        {
            CPH.LogInfo($"[Charon|Redeem] ERROR: {ex.Message}");
            CPH.SetArgument("SpentOk", "False");
            return true;
        }
    }

    private int ReadPointsCost()
    {
        foreach (var kv in args)
        {
            if (kv.Key.IndexOf("cost", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                int val;
                if (int.TryParse(kv.Value?.ToString(), out val)) return val;
            }
        }
        try
        {
            string gv = CPH.GetGlobalVar<string>("RedeemCost");
            if (!string.IsNullOrEmpty(gv))
            {
                int val;
                if (int.TryParse(gv, out val)) return val;
            }
        }
        catch { }
        return 0;
    }
}
