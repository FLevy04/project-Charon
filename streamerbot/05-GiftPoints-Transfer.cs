// Gift Points — transfer points between users through Charon Bank (existing validations kept).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    public List<Tuple<string, string>> GetFullDisplayList()
    {
        var userList = new List<Tuple<string, string>>();
        List<UserVariableValue<string>> userPointsList = CPH.GetYouTubeUsersVar<string>("points", true);
        foreach (UserVariableValue<string> userValue in userPointsList)
        {
            string userName = userValue.UserLogin;
            string normalizedName = userName.TrimStart('@').Trim();
            userList.Add(new Tuple<string, string>(userName, normalizedName));
        }
        return userList;
    }

    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("CharonApiKey") ?? "";
        string bankBase = (CPH.GetGlobalVar<string>("CharonBankUrl") ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(apiKey) || string.IsNullOrEmpty(bankBase))
        {
            CPH.LogInfo("[Charon|Gift] ERROR: Global variable 'CharonApiKey' or 'CharonBankUrl' is empty.");
            return false;
        }

        var userId = args["userId"].ToString();
        int gifterPoints = Convert.ToInt32(args["points"].ToString());
        string rawInput = args["rawInput"].ToString();
        string user = args["user"].ToString().Trim();
        string[] split = rawInput.Split('+');
        string targetUserName = split[0].TrimStart('@').Trim();
        string pointsToGift = split[1].ToString();

        CPH.SetArgument("targetUserName", targetUserName);
        var listUser = GetFullDisplayList();

        if (!listUser.Any(t => t.Item2.Equals(targetUserName, StringComparison.OrdinalIgnoreCase)))
        {
            CPH.SetArgument("nameExists", "False");
            return true;
        }

        int count = listUser.Count(t => t.Item2.Equals(targetUserName, StringComparison.OrdinalIgnoreCase));
        if (count > 1)
        {
            CPH.SetArgument("duplicateName", "True");
            return true;
        }
        if (user.TrimStart('@').Equals(targetUserName, StringComparison.OrdinalIgnoreCase))
        {
            CPH.SetArgument("corrupt", "True");
            CPH.SendYouTubeMessage(user + ", you can't gift yourself points...", true);
            return false;
        }

        CPH.SetArgument("duplicateName", "False");
        var pair = listUser.FirstOrDefault(t => t.Item2.Equals(targetUserName, StringComparison.OrdinalIgnoreCase));
        if (pair == null)
        {
            CPH.SetArgument("nameExists", "False");
            return true;
        }
        var targetUserNameActual = pair.Item1;
        CPH.SetArgument("targetUserNameActual", targetUserNameActual);

        int giftedPoints;
        if (!int.TryParse(pointsToGift, out giftedPoints))
        {
            CPH.SetArgument("invalidAmount", "True");
            return true;
        }
        if (giftedPoints < 0)
        {
            CPH.SetArgument("invalidAmount", "True");
            return true;
        }
        if (gifterPoints < giftedPoints)
        {
            CPH.SetArgument("notEnoughPoints", "True");
            return true;
        }

        var payload = new { from = user, to = targetUserNameActual, amount = giftedPoints };
        string json = JsonConvert.SerializeObject(payload);

        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                HttpResponseMessage resp = client.PostAsync(bankBase + "/api/transfer", content)
                                              .GetAwaiter().GetResult();
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                int status = (int)resp.StatusCode;
                CPH.SetArgument("HttpStatus", status);
                CPH.SetArgument("HttpBody", body);

                if (status == 200)
                {
                    CPH.SetArgument("giftedPoints", giftedPoints);
                    CPH.SetArgument("pointsUpdateComplete", "True");
                    var j = JObject.Parse(body);
                    int decayLost = (int)(j["decay"]?["lost"] ?? 0);
                    if (decayLost > 0)
                        CPH.SendYouTubeMessage($"@{user}, it looks like {decayLost:N0} of your points went stale 🥀");
                    return true;
                }

                CPH.SetArgument("notEnoughPoints", "True");
                return true;
            }
        }
        catch (Exception ex)
        {
            CPH.LogInfo($"[Charon|Gift] ERROR: {ex.Message}");
            CPH.SetArgument("notEnoughPoints", "True");
            return true;
        }
    }
}
