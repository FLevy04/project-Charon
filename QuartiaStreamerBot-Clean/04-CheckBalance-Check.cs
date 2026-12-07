// Check Balance — cek saldo + decay via Bank (ganti C# hitung decay).
using System;
using System.Net.Http;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    private const string BankBase = "http://localhost:4440";

    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("QuartiaApiKey") ?? "";
        if (string.IsNullOrEmpty(apiKey))
        {
            CPH.LogInfo("[Bank|Check] ERROR: Global 'QuartiaApiKey' kosong.");
            return false;
        }

        string userName = args["userName"].ToString();
        string url = BankBase + "/api/check/" + Uri.EscapeDataString(userName);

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
            CPH.LogInfo($"[Bank|Check] ERROR: {ex.Message}");
            return false;
        }
    }
}
