// Check Balance — read balance + apply decay through Charon Bank (replaces local decay C#).
using System;
using System.Net.Http;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("CharonApiKey") ?? "";
        string bankBase = (CPH.GetGlobalVar<string>("CharonBankUrl") ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(apiKey) || string.IsNullOrEmpty(bankBase))
        {
            CPH.LogInfo("[Charon|Check] ERROR: Global variable 'CharonApiKey' or 'CharonBankUrl' is empty.");
            return false;
        }

        string userName = args["userName"].ToString();
        string url = bankBase + "/api/check/" + Uri.EscapeDataString(userName);

        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                HttpResponseMessage resp = client.GetAsync(url).GetAwaiter().GetResult();
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                int status = (int)resp.StatusCode;
                CPH.SetArgument("HttpStatus", status);
                CPH.SetArgument("HttpBody", body);

                if (status == 200)
                {
                    var j = JObject.Parse(body);
                    int balance = (int)j["balance"];
                    int decayLost = (int)(j["decay"]["lost"] ?? 0);
                    CPH.SetArgument("Points", balance);
                    CPH.SetArgument("DecayLost", decayLost);
                    return true;
                }
                return false;
            }
        }
        catch (Exception ex)
        {
            CPH.LogInfo($"[Charon|Check] ERROR: {ex.Message}");
            return false;
        }
    }
}
